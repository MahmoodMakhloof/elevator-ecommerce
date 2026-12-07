'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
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
  n === 1 ? 'دليل واحد' : n === 2 ? 'دليلان' : `${n.toLocaleString('ar-EG-u-nu-latn')} أدلة`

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
      className="flex w-full max-w-xl items-center gap-2 rounded-xl border border-scrim-foreground/20 bg-scrim-foreground/[0.06] p-1.5 focus-within:border-electric"
    >
      <Search className="ms-3 size-5 shrink-0 text-scrim-foreground/60" />
      <label htmlFor="hero-guide-search" className="sr-only">
        ابحث عن مشكلة أو قطعة
      </label>
      <input
        id="hero-guide-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="الباب لا يُغلق، فرامل، انفرتر…"
        className="h-11 min-w-0 flex-1 bg-transparent text-base text-scrim-foreground outline-none placeholder:text-scrim-foreground/45"
      />
      <button
        type="submit"
        className="h-11 shrink-0 rounded-lg bg-electric px-5 text-sm font-bold text-electric-foreground transition-colors hover:bg-electric-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric"
      >
        ابحث
      </button>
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
    <figure className="mx-auto w-full max-w-[460px]">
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
                className={`absolute left-0 -translate-y-1/2 rounded-md py-1 pe-2 ps-1 text-start transition-colors focus-visible:outline-2 focus-visible:outline-electric ${on ? 'text-electric' : 'text-scrim-foreground hover:text-electric'}`}
                style={{
                  top: `${(ZONE_CALLOUTS[z].y / HOISTWAY_VIEWBOX.h) * 100}%`,
                  width: `${labelCol}%`,
                }}
              >
                <span className="block text-[13px] font-bold leading-5 sm:text-sm">
                  {MAP_LABELS[z]}
                </span>
                <span className="block text-[11px] leading-4 text-scrim-foreground/60 sm:text-xs">
                  {guidesWord(counts[z])}
                </span>
              </button>
            )
          },
        )}
      </div>
      <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-scrim-foreground/15 pt-4 text-xs leading-6 text-scrim-foreground/60">
        <span>اختر مكاناً في المصعد لتعرض أدلته.</span>
        <button
          type="button"
          aria-pressed={zone === 'system'}
          onClick={() => pick('system')}
          onMouseEnter={() => setPreview('system')}
          onMouseLeave={() => setPreview(null)}
          className={`rounded-md border px-3 py-1.5 font-semibold transition-colors ${zone === 'system' ? 'border-electric text-electric' : 'border-scrim-foreground/25 text-scrim-foreground hover:border-electric'}`}
        >
          أعراض تخص {MAP_LABELS.system}: {guidesWord(counts.system)}
        </button>
      </figcaption>
    </figure>
  )
}

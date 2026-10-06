'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import {
  Activity,
  Zap,
  Cog,
  GraduationCap,
  ArrowLeft,
  MapPin,
  Search,
  X,
} from 'lucide-react'
import type { GuideCategory, GuideZone } from '@/content/guides/types'
import { GUIDE_ZONES, ZONE_LABELS_AR } from '@/content/guides/types'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { guideHref, type HubGuide } from './hub-data'
import { useGuideHub } from './GuideHubState'

const GROUPS = [
  {
    cat: 'symptom',
    title: 'ابدأ من المشكلة',
    desc: 'صف ما تلاحظه، واعرف التصرف الآمن ومتى تطلب الفني.',
    icon: Activity,
  },
  {
    cat: 'foundational',
    title: 'الاستخدام والصيانة الوقائية',
    desc: 'أساسيات يحتاجها المالك والراكب والفني قبل أي عطل.',
    icon: GraduationCap,
  },
  {
    cat: 'electrical',
    title: 'الكهرباء والتحكم',
    desc: 'افهم وظيفة القطعة واقرأ الإشارة قبل الحكم عليها.',
    icon: Zap,
  },
  {
    cat: 'mechanical',
    title: 'الميكانيكا وأنظمة السلامة',
    desc: 'الجر والفرامل والأبواب: تشخيص مرتبط بطراز المصعد.',
    icon: Cog,
  },
] as const

export function normalizeGuideSearch(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .trim()
}

const ar = (n: number) => n.toLocaleString('ar-EG')

function Chip({
  on,
  onClick,
  children,
  label,
  disabled = false,
}: {
  on: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
  label?: string
}) {
  return (
    <Button
      type="button"
      variant={on ? 'default' : 'outline'}
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'h-11 shrink-0 snap-start rounded-full px-4 font-medium shadow-none',
        !on && 'border-border',
        'disabled:opacity-45',
      )}
    >
      {children}
    </Button>
  )
}

export function GuideHubGrid({ guides }: { guides: HubGuide[] }) {
  const { query, setQuery, category, setCategory, zone, setZone, reset } =
    useGuideHub()

  const matchesQuery = useMemo(() => {
    const words = normalizeGuideSearch(query).split(/\s+/).filter(Boolean)
    return (g: HubGuide) => {
      const hay = normalizeGuideSearch(g.search)
      return words.every((w) => hay.includes(w))
    }
  }, [query])

  const byQuery = useMemo(
    () => guides.filter(matchesQuery),
    [guides, matchesQuery],
  )
  const filtered = byQuery.filter(
    (g) =>
      (category === 'all' || g.category === category) &&
      (zone === 'all' || g.zone === zone),
  )
  const catCount = (c: GuideCategory | 'all') =>
    byQuery.filter(
      (g) =>
        (c === 'all' || g.category === c) &&
        (zone === 'all' || g.zone === zone),
    ).length
  const zoneCount = (z: GuideZone) =>
    byQuery.filter(
      (g) => g.zone === z && (category === 'all' || g.category === category),
    ).length
  const narrowed = query || category !== 'all' || zone !== 'all'

  return (
    <section
      id="guide-library"
      aria-labelledby="guide-library-title"
      className="scroll-mt-[calc(var(--header-h)+1rem)]"
    >
      <div className="mb-5 max-w-2xl md:mb-6">
        <h2 id="guide-library-title" className="text-h2 text-foreground">
          مكتبة الأدلة
        </h2>
        <p className="mt-2 text-body leading-7 text-muted-foreground">
          {ar(guides.length)} دليلاً مرتبة حسب نوع المشكلة. صفِّ بالنوع أو
          بمكان القطعة في المصعد.
        </p>
      </div>

      <div className="mb-8">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <label htmlFor="guide-search" className="sr-only">
            ابحث في أدلة الصيانة
          </label>
          <Input
            id="guide-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث بالمشكلة أو اسم القطعة… مثل: الباب، فرامل، انفرتر"
            className="h-12 pe-12 ps-12 md:text-base"
          />
          {query && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setQuery('')}
              aria-label="مسح البحث"
              className="absolute end-1 top-1/2 size-11 -translate-y-1/2"
            >
              <X />
            </Button>
          )}
        </div>
        {/* Filter rows: one swipeable line on phones, wrapping from md up. */}
        <div
          role="group"
          className="-mx-4 mt-3 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 pb-1 sm:scroll-px-6 [scrollbar-width:none] sm:-mx-6 sm:px-6 md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
          aria-label="تصفية حسب نوع الدليل"
        >
          {[{ cat: 'all', title: 'كل الأدلة' } as const, ...GROUPS].map((g) => (
            <Chip
              key={g.cat}
              on={category === g.cat}
              disabled={category !== g.cat && catCount(g.cat) === 0}
              onClick={() => setCategory(g.cat)}
            >
              {g.title}
              <span
                className={`text-caption ${category === g.cat ? 'text-primary-foreground/75' : 'text-muted-foreground'}`}
              >
                {ar(catCount(g.cat))}
              </span>
            </Chip>
          ))}
        </div>
        <div
          role="group"
          className="-mx-4 mt-2 flex snap-x scroll-px-4 items-center gap-2 overflow-x-auto px-4 pb-1 sm:scroll-px-6 [scrollbar-width:none] sm:-mx-6 sm:px-6 md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
          aria-label="تصفية حسب مكان القطعة"
        >
          <span className="flex shrink-0 snap-start items-center gap-1 text-caption text-muted-foreground">
            <MapPin className="size-3.5" aria-hidden />
            المكان
          </span>
          <Chip on={zone === 'all'} onClick={() => setZone('all')}>
            أي مكان
          </Chip>
          {GUIDE_ZONES.map((z) => (
            <Chip
              key={z}
              on={zone === z}
              disabled={zone !== z && zoneCount(z) === 0}
              onClick={() => setZone(z)}
            >
              {ZONE_LABELS_AR[z]}
              <span
                className={`text-caption ${zone === z ? 'text-primary-foreground/75' : 'text-muted-foreground'}`}
              >
                {ar(zoneCount(z))}
              </span>
            </Chip>
          ))}
        </div>
        <div className="mt-2 flex min-h-11 items-center justify-between gap-3 text-small">
          <p aria-live="polite" className="text-muted-foreground">
            {narrowed
              ? `${ar(filtered.length)} من ${ar(guides.length)} دليلاً`
              : `${ar(guides.length)} دليلاً`}
          </p>
          {narrowed && (
            <Button type="button" variant="link" onClick={reset} className="h-11 px-2">
              مسح التصفية
            </Button>
          )}
        </div>
      </div>

      {filtered.length === 0 && (
        <EmptyState
          icon={<Search />}
          title="لم نجد دليلاً بهذا الوصف"
          description="جرّب اسم القطعة أو كلمة أقصر، أو اعرض المكتبة كاملة."
          action={
            <Button type="button" variant="outline" size="touch" onClick={reset}>
              إظهار كل الأدلة
            </Button>
          }
        />
      )}

      <div className="space-y-6 md:space-y-8">
        {GROUPS.map((group) => {
          const list = filtered.filter((g) => g.category === group.cat)
          if (!list.length) return null
          const Icon = group.icon
          return (
            <Card key={group.cat} className="overflow-hidden">
              <section
                id={group.cat}
                aria-labelledby={`group-${group.cat}`}
                className="scroll-mt-[calc(var(--header-h)+1rem)]"
              >
                <header className="flex items-center gap-4 bg-surface px-4 py-4 md:px-6">
                  <div className="grid size-10 shrink-0 place-items-center rounded bg-accent text-primary">
                    <Icon className="size-5" aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 id={`group-${group.cat}`} className="text-h3 text-foreground">
                      {group.title}
                    </h3>
                    <p className="text-small leading-6 text-muted-foreground">
                      {group.desc}
                    </p>
                  </div>
                </header>
                <ul className="grid md:grid-cols-2">
                  {list.map((g, i) => (
                    <li
                      key={g.slug}
                      className={`border-t border-border ${i % 2 === 1 ? 'md:border-s' : ''}`}
                    >
                      <Link
                        href={guideHref(g.slug)}
                        className="group flex h-full items-start gap-4 px-4 py-4 transition-colors hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none md:px-6"
                      >
                        <div className="min-w-0 flex-1">
                          <h4 className="text-body font-bold leading-7 group-hover:text-primary">
                            {g.name}
                          </h4>
                          {g.angle && (
                            <p className="text-small leading-6 text-muted-foreground">
                              {g.angle}
                            </p>
                          )}
                          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3" aria-hidden />
                              {ZONE_LABELS_AR[g.zone]}
                            </span>
                            {g.nameEn && g.category !== 'symptom' && (
                              <span dir="ltr">{g.nameEn}</span>
                            )}
                          </p>
                        </div>
                        <ArrowLeft
                          className="mt-1.5 size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary ltr:rotate-180"
                          aria-hidden
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </Card>
          )
        })}
      </div>
    </section>
  )
}

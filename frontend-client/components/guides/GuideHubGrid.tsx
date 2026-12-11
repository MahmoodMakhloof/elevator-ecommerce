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
import {
  GUIDE_TOPICS,
  GUIDE_TOPIC_LABELS_AR,
  GUIDE_ZONES,
  ZONE_LABELS_AR,
} from '@/content/guides/types'
import { highlightParts, textMatchesQuery } from '@/content/guides/hub'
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

const ar = (n: number) => n.toLocaleString('ar-EG-u-nu-latn')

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
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-2 rounded-md border px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:border-border-strong hover:bg-muted'} disabled:pointer-events-none disabled:opacity-45`}
    >
      {children}
    </button>
  )
}

export function GuideHubGrid({ guides }: { guides: HubGuide[] }) {
  const {
    query,
    setQuery,
    category,
    setCategory,
    zone,
    setZone,
    topic,
    setTopic,
    audience,
    setAudience,
    reset,
  } = useGuideHub()

  // Shared with the app: Arabic spelling folds + everyday words (مش بيتحرك، دوشة، محبوس…).
  const matchesQuery = useMemo(
    () => (g: HubGuide) => textMatchesQuery(g.search, query),
    [query],
  )

  const byQuery = useMemo(
    () => guides.filter(matchesQuery),
    [guides, matchesQuery],
  )
  const filtered = byQuery.filter(
    (g) =>
      (category === 'all' || g.category === category) &&
      (zone === 'all' || g.zone === zone) &&
      (topic === 'all' || g.topic === topic) &&
      (audience === 'all' ||
        audience === 'technician' ||
        g.audience !== 'technician'),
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
  const narrowed =
    query || category !== 'all' || zone !== 'all' || topic !== 'all' || audience !== 'all'

  return (
    <section
      dir="rtl"
      id="guide-library"
      aria-labelledby="guide-library-title"
      className="scroll-mt-24"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2
            id="guide-library-title"
            className="text-2xl font-bold tracking-tight md:text-3xl"
          >
            مكتبة الأدلة
          </h2>
          <p className="mt-2 leading-7 text-muted-foreground">
            {ar(guides.length)} دليلاً مرتبة حسب نوع المشكلة. صفِّ بالنوع أو
            بمكان القطعة في المصعد.
          </p>
        </div>
      </div>

      <div className="mb-8">
        <div className="relative">
          <Search className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
          <label htmlFor="guide-search" className="sr-only">
            ابحث في أدلة الصيانة
          </label>
          <input
            id="guide-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث بالمشكلة أو اسم القطعة… مثل: الباب، فرامل، انفرتر"
            className="h-12 w-full rounded-lg border border-input bg-card ps-12 pe-12 text-base outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="مسح البحث"
              className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-md p-2.5 hover:bg-muted"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div
          className="mt-3 flex gap-2 overflow-x-auto pb-1"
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
                className={`text-xs ${category === g.cat ? 'text-primary-foreground/75' : 'text-muted-foreground'}`}
              >
                {ar(catCount(g.cat))}
              </span>
            </Chip>
          ))}
        </div>
        <div
          className="mt-2 flex items-center gap-2 overflow-x-auto pb-1"
          aria-label="تصفية حسب المجال"
        >
          <span className="shrink-0 text-xs text-muted-foreground">المجال</span>
          <Chip on={topic === 'all'} onClick={() => setTopic('all')}>
            كل المجالات
          </Chip>
          {GUIDE_TOPICS.map((t) => (
            <Chip key={t} on={topic === t} onClick={() => setTopic(topic === t ? 'all' : t)}>
              {GUIDE_TOPIC_LABELS_AR[t]}
            </Chip>
          ))}
        </div>
        <div
          className="mt-2 flex items-center gap-2 overflow-x-auto pb-1"
          aria-label="تصفية حسب القارئ"
        >
          <span className="shrink-0 text-xs text-muted-foreground">لمن؟</span>
          <Chip on={audience === 'all'} onClick={() => setAudience('all')}>
            الكل
          </Chip>
          <Chip on={audience === 'owner'} onClick={() => setAudience('owner')}>
            للمالك
          </Chip>
          <Chip
            on={audience === 'technician'}
            onClick={() => setAudience('technician')}
          >
            للفني
          </Chip>
        </div>
        <div
          className="mt-2 flex items-center gap-2 overflow-x-auto pb-1"
          aria-label="تصفية حسب مكان القطعة"
        >
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3.5" />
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
                className={`text-xs ${zone === z ? 'text-primary-foreground/75' : 'text-muted-foreground'}`}
              >
                {ar(zoneCount(z))}
              </span>
            </Chip>
          ))}
        </div>
        <div className="mt-2 flex min-h-6 items-center justify-between gap-3 text-sm">
          <p aria-live="polite" className="text-muted-foreground">
            {narrowed
              ? `${ar(filtered.length)} من ${ar(guides.length)} دليلاً`
              : `${ar(guides.length)} دليلاً`}
          </p>
          {narrowed && (
            <button
              type="button"
              onClick={reset}
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              مسح التصفية
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 && (
        <div className="rounded-xl border border-dashed border-border-strong p-7 text-center">
          <h3 className="font-bold">لم نجد دليلاً بهذا الوصف</h3>
          <p className="mt-2 text-muted-foreground">
            جرّب اسم القطعة أو كلمة أقصر، أو اعرض المكتبة كاملة.
          </p>
          <button
            type="button"
            className="mt-4 font-semibold text-primary underline underline-offset-4"
            onClick={reset}
          >
            إظهار كل الأدلة
          </button>
        </div>
      )}

      <div className="space-y-5">
        {GROUPS.map((group) => {
          const list = filtered.filter((g) => g.category === group.cat)
          if (!list.length) return null
          const Icon = group.icon
          return (
            <section
              key={group.cat}
              id={group.cat}
              aria-labelledby={`group-${group.cat}`}
              className="scroll-mt-32 overflow-hidden rounded-xl border border-border bg-card"
            >
              <header className="flex items-center gap-4 bg-surface px-5 py-4 md:px-6">
                <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
                  <Icon className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 id={`group-${group.cat}`} className="text-lg font-bold">
                    {group.title}
                  </h3>
                  <p className="text-sm leading-6 text-muted-foreground">
                    {group.desc}
                  </p>
                </div>
              </header>
              <ul className="grid grid-cols-1 md:grid-cols-2">
                {list.map((g, i) => (
                  <li
                    key={g.slug}
                    className={`border-t border-border ${i % 2 === 1 ? 'md:border-s' : ''}`}
                  >
                    <Link
                      href={guideHref(g.slug)}
                      className="group flex h-full items-start gap-4 px-5 py-4 transition-colors hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none md:px-6"
                    >
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold leading-7 group-hover:text-primary">
                          {highlightParts(g.name, query).map((p, i) =>
                            p.hit ? (
                              <mark key={i} className="rounded bg-accent px-0.5 text-primary">
                                {p.text}
                              </mark>
                            ) : (
                              <span key={i}>{p.text}</span>
                            ),
                          )}
                        </h4>
                        {g.line && (
                          <p className="text-sm leading-6 text-muted-foreground">
                            {g.line}
                          </p>
                        )}
                        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3" />
                            {ZONE_LABELS_AR[g.zone]}
                          </span>
                          {g.nameEn && g.category !== 'symptom' && (
                            <span dir="ltr">{g.nameEn}</span>
                          )}
                        </p>
                      </div>
                      <ArrowLeft className="mt-1.5 size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </section>
  )
}

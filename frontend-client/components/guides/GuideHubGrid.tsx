'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity,
  Zap,
  Cog,
  GraduationCap,
  ArrowLeft,
  Search,
  X,
} from 'lucide-react'
import type { MaintenanceGuide, GuideCategory } from '@/content/guides/types'

const GROUPS = [
  {
    cat: 'symptom',
    title: 'ابدأ من المشكلة',
    desc: 'مش بيتحرك؟ الباب مش بيقفل؟ ابدأ بوصف ما تلاحظه.',
    icon: Activity,
  },
  {
    cat: 'foundational',
    title: 'الاستخدام والصيانة الوقائية',
    desc: 'معرفة أساسية للعميل والمالك والفني.',
    icon: GraduationCap,
  },
  {
    cat: 'electrical',
    title: 'الكهرباء والتحكم',
    desc: 'افهم الوظيفة واقرأ الإشارة قبل الحكم على القطعة.',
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
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .trim()
}

export function GuideHubGrid({ guides }: { guides: MaintenanceGuide[] }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<GuideCategory | 'all'>('all')
  const filtered = useMemo(() => {
    const words = normalizeGuideSearch(query).split(/\s+/).filter(Boolean)
    return guides.filter(
      (g) =>
        (category === 'all' || g.category === category) &&
        words.every((word) =>
          normalizeGuideSearch(
            [g.titleAr, ...g.keywords, ...g.symptoms].join(' '),
          ).includes(word),
        ),
    )
  }, [guides, query, category])
  return (
    <div dir="rtl" className="space-y-9" id="guide-library">
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-semibold text-primary">
              مكتبة المعرفة
            </p>
            <h2 className="text-2xl font-bold md:text-3xl">
              كل سؤال له بداية واضحة.
            </h2>
          </div>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {filtered.length.toLocaleString('ar-EG')} دليل متاح
          </p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute right-4 top-4 size-5 text-muted-foreground" />
          <label htmlFor="guide-search" className="sr-only">
            ابحث في أدلة الصيانة
          </label>
          <input
            id="guide-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث بالمشكلة أو اسم القطعة… مثل: الباب، فرامل، انفرتر"
            className="h-14 w-full rounded-2xl border border-border bg-card ps-12 pe-12 text-base outline-none focus:ring-2 focus:ring-primary"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="مسح البحث"
              className="absolute left-2 top-2 rounded-lg p-3 hover:bg-muted"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2" aria-label="تصفية حسب التصنيف">
          {[{ cat: 'all', title: 'كل الأدلة' }, ...GROUPS].map((g) => (
            <button
              key={g.cat}
              aria-pressed={category === g.cat}
              onClick={() => setCategory(g.cat as typeof category)}
              className={`rounded-full border px-4 py-2.5 text-sm font-medium transition-colors ${category === g.cat ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-muted'}`}
            >
              {g.title}
            </button>
          ))}
        </div>
      </div>
      {filtered.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <h3 className="font-bold">لم نجد دليلاً بهذا الوصف</h3>
          <p className="mt-2 text-muted-foreground">
            جرّب اسم القطعة أو كلمة أقصر، أو اعرض المكتبة كاملة.
          </p>
          <button
            className="mt-4 text-primary underline"
            onClick={() => {
              setQuery('')
              setCategory('all')
            }}
          >
            إظهار كل الأدلة
          </button>
        </div>
      )}
      {GROUPS.map((group) => {
        const list = filtered.filter((g) => g.category === group.cat)
        if (!list.length) return null
        const Icon = group.icon
        return (
          <section key={group.cat} id={group.cat} className="scroll-mt-28">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-accent p-3 text-primary">
                <Icon className="size-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold">{group.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {group.desc}
                </p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((g, i) => (
                <Link
                  key={g.slug}
                  href={`/guides/${encodeURIComponent(g.slug)}`}
                  className="group flex flex-col rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/60 hover:bg-accent/30 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <div className="mb-5 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {g.category === 'foundational'
                        ? 'معرفة ومتابعة'
                        : g.category === 'symptom'
                          ? 'للعميل والفني'
                          : 'شرح + فحص متخصص'}
                    </span>
                    <span className="font-mono text-primary/60">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <h4 className="text-lg font-bold leading-8 group-hover:text-primary">
                    {g.titleAr}
                  </h4>
                  <p className="mt-3 line-clamp-3 flex-1 text-sm leading-7 text-muted-foreground">
                    {g.summaryAr[0]}
                  </p>
                  <span className="mt-6 flex items-center justify-between border-t border-border pt-4 text-sm font-semibold text-primary">
                    افهم المشكلة
                    <ArrowLeft className="size-4" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

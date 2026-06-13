import Link from 'next/link'
import { Activity, Zap, Cog, GraduationCap, ChevronLeft, ShoppingCart } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { MaintenanceGuide, GuideCategory } from '@/content/guides/types'
import { STEP_TITLES_AR } from '@/content/guides/types'
import { guideBySlug } from '@/content/guides'
import { Badge } from '@/components/ui/badge'
import { toArabicDigits } from '@/lib/utils'
import { GuideSteps } from './GuideSteps'
import { SafetyCallout } from './SafetyCallout'
import { GuideFaq } from './GuideFaq'
import { RelatedParts } from './RelatedParts'
import { GuideJsonLd } from './GuideJsonLd'
import { GuideFlowDiagram } from './GuideFlowDiagram'

const CATEGORY_META: Record<GuideCategory, { label: string; icon: LucideIcon }> = {
  symptom: { label: 'حسب العَرَض', icon: Activity },
  electrical: { label: 'عطل كهربائي', icon: Zap },
  mechanical: { label: 'عطل ميكانيكي', icon: Cog },
  foundational: { label: 'أساسيات ومرجع', icon: GraduationCap },
}

export function GuideArticle({ guide }: { guide: MaintenanceGuide }) {
  const related = (guide.relatedGuides ?? []).map(guideBySlug).filter(Boolean) as MaintenanceGuide[]
  const foundational = guide.category === 'foundational'
  const cat = CATEGORY_META[guide.category]
  const CatIcon = cat.icon

  return (
    <div dir="rtl" className="min-h-screen pb-20">
      <GuideJsonLd guide={guide} />

      {/* ── HEADER BAND ─────────────────────────────────────── */}
      <header className="relative overflow-hidden bg-ink pb-12 pt-8 text-ink-foreground md:pb-14">
        <div className="blueprint-grid pointer-events-none absolute inset-0" aria-hidden />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent to-ink"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -top-24 left-1/3 size-[26rem] rounded-full bg-electric/15 blur-3xl"
          aria-hidden
        />
        <div className="container relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <nav className="mb-5 flex items-center gap-1.5 text-sm text-ink-foreground/55">
            <Link href="/" className="hover:text-ink-foreground">الرئيسية</Link>
            <ChevronLeft className="size-3.5" />
            <Link href="/guides" className="hover:text-ink-foreground">دليل الصيانة</Link>
            <ChevronLeft className="size-3.5" />
            <span className="line-clamp-1 text-ink-foreground/85">{cat.label}</span>
          </nav>

          <Badge variant="electric" className="mb-4 bg-electric/15">
            <CatIcon className="size-3.5" />
            {cat.label}
          </Badge>

          <h1 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight md:text-4xl">
            {guide.titleAr}
          </h1>

          <div className="mt-4 max-w-3xl space-y-2">
            {guide.summaryAr.map((p, i) => (
              <p key={i} className="leading-8 text-ink-foreground/75">{p}</p>
            ))}
          </div>
        </div>
      </header>

      {/* ── BODY ────────────────────────────────────────────── */}
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* diagnostic-flow diagram (overlaps the header) */}
        <div className="-mt-6">
          <GuideFlowDiagram steps={guide.steps} foundational={foundational} />
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-3">
          {/* main column */}
          <div className="space-y-10 lg:col-span-2">
            {!foundational && guide.symptoms.length > 0 && (
              <section>
                <h2 className="mb-3 text-xl font-bold">أعراض العطل</h2>
                <div className="flex flex-wrap gap-2">
                  {guide.symptoms.map((s, i) => (
                    <span
                      key={i}
                      className="rounded-lg border border-border bg-card px-3 py-2 text-sm leading-6 text-foreground/90"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </section>
            )}

            <SafetyCallout warnings={guide.safetyWarnings} />

            <section>
              <h2 className="mb-4 text-xl font-bold">
                {foundational ? 'الشرح بالتفصيل' : 'خطوات التشخيص والإصلاح'}
              </h2>
              <GuideSteps steps={guide.steps} />
            </section>

            <RelatedParts keywords={guide.relatedPartKeywords ?? guide.keywords} />
            <GuideFaq faq={guide.faq} />
          </div>

          {/* sticky sidebar */}
          <aside className="lg:col-span-1">
            <div className="space-y-5 lg:sticky lg:top-24">
              <nav className="rounded-xl border border-border bg-card p-4">
                <div className="mb-2 text-sm font-bold">محتويات الدليل</div>
                <ul className="space-y-0.5 text-sm">
                  {guide.steps.map((s, i) => (
                    <li key={s.key}>
                      <a
                        href={`#step-${s.key}`}
                        className="flex items-center gap-2 rounded px-2 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <span className="font-bold text-electric">{toArabicDigits(i + 1)}</span>
                        {s.titleAr ?? STEP_TITLES_AR[s.key]}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>

              {related.length > 0 && (
                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="mb-2 text-sm font-bold">أدلّة مرتبطة</div>
                  <ul className="space-y-1.5 text-sm">
                    {related.map((g) => (
                      <li key={g.slug}>
                        <Link
                          href={`/guides/${encodeURIComponent(g.slug)}`}
                          className="flex items-start gap-1 text-electric hover:underline"
                        >
                          <ChevronLeft className="mt-1 size-3.5 shrink-0" />
                          <span className="line-clamp-1">{g.titleAr}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Link
                href="/items"
                className="group relative block overflow-hidden rounded-xl border border-border bg-ink p-4 text-ink-foreground"
              >
                <div className="blueprint-grid pointer-events-none absolute inset-0" aria-hidden />
                <div className="relative z-10">
                  <div className="flex items-center gap-2 font-bold">
                    <ShoppingCart className="size-4 text-electric" />
                    قطع غيار المصاعد
                  </div>
                  <p className="mt-1 text-xs leading-6 text-ink-foreground/65">
                    من موردين معتمدين — بسعر وتوفّر واضح.
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-electric">
                    تصفّح المتجر
                    <ChevronLeft className="size-4 transition-transform group-hover:-translate-x-1" />
                  </span>
                </div>
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}

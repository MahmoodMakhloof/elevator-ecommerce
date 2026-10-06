import Link from 'next/link'
import {
  ArrowLeft,
  ChevronLeft,
  BookOpen,
  Users,
  AlertTriangle,
  ArrowUpRight,
  Wrench,
} from 'lucide-react'
import type { MaintenanceGuide } from '@/content/guides/types'
import { STEP_TITLES_AR } from '@/content/guides/types'
import { guideBySlug } from '@/content/guides'
import { GuideSteps } from './GuideSteps'
import { SafetyCallout } from './SafetyCallout'
import { GuideFaq } from './GuideFaq'
import { RelatedParts } from './RelatedParts'
import { GuideJsonLd } from './GuideJsonLd'
import { GuideConceptDiagram } from './GuideConceptDiagram'
import { GuideChecklist } from './GuideChecklist'
import { GuideLocationMap } from './GuideLocationMap'
import { Card } from '@/components/ui/card'
import { AR_CONTENT } from '@/lib/i18n/content-dir'
import { Button } from '@/components/ui/button'
import { guideHref, splitGuideTitle } from './hub-data'
const CATEGORIES = {
  symptom: 'من العَرَض إلى الفحص',
  electrical: 'الكهرباء والتحكم',
  mechanical: 'الميكانيكا والسلامة',
  foundational: 'الاستخدام والمعرفة الأساسية',
}

export function GuideArticle({ guide }: { guide: MaintenanceGuide }) {
  const related = (guide.relatedGuides ?? [])
    .map(guideBySlug)
    .filter(Boolean) as MaintenanceGuide[]
  const foundational = guide.category === 'foundational'
  const minutes = Math.max(
    3,
    Math.ceil(
      JSON.stringify([
        guide.summaryAr,
        guide.steps,
        guide.faq,
        guide.safetyWarnings,
      ]).split(/\s+/).length / 150,
    ),
  )
  const crumb =
    'inline-flex min-h-11 items-center rounded transition-colors hover:text-navy-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
  return (
    <div {...AR_CONTENT} className="pb-14 md:pb-20">
      <GuideJsonLd guide={guide} />
      <header className="border-b border-border bg-navy text-navy-foreground">
        <div className="container mx-auto grid max-w-6xl items-center gap-7 px-4 py-6 sm:px-6 md:grid-cols-[1fr_230px] md:py-12 lg:px-8">
          <div className="min-w-0">
            <nav
              aria-label="مسار التنقل"
              className="mb-4 flex flex-wrap items-center gap-x-1 text-caption text-navy-foreground/75 md:mb-6"
            >
              <Link href="/" className={crumb}>
                الرئيسية
              </Link>
              <ChevronLeft className="size-3 ltr:rotate-180" aria-hidden />
              <Link href="/guides" className={`${crumb} text-electric`}>
                دليل الصيانة
              </Link>
              <ChevronLeft className="size-3 ltr:rotate-180" aria-hidden />
              <span>{CATEGORIES[guide.category]}</span>
            </nav>
            <p className="mb-3 text-small font-semibold text-electric">
              {CATEGORIES[guide.category]}
            </p>
            <h1 className="text-h1 text-navy-foreground">{guide.titleAr}</h1>
            <div className="mt-4 max-w-[68ch] space-y-2">
              {guide.summaryAr.map((p) => (
                <p
                  key={p}
                  className="text-body leading-8 text-navy-foreground/75"
                >
                  {p}
                </p>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-navy-foreground/75">
              <span>{minutes.toLocaleString('ar-EG')} دقائق قراءة</span>
              <span>
                تحديث المحتوى:{' '}
                <time dateTime={guide.updatedAt}>
                  {new Date(guide.updatedAt + 'T00:00:00Z').toLocaleDateString(
                    'ar-EG',
                    {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                      timeZone: 'UTC',
                    },
                  )}
                </time>
              </span>
              <a
                href="#guide-sources"
                className="inline-flex min-h-11 items-center text-electric underline underline-offset-4"
              >
                {guide.sources.length.toLocaleString('ar-EG')} مراجع ونطاق
                استخدامها
              </a>
            </div>
          </div>
          <GuideLocationMap
            zone={guide.zone}
            className="mx-auto w-full max-w-[200px] md:max-w-none [&_figcaption]:text-navy-foreground/75"
          />
        </div>
      </header>
      <div className="container mx-auto max-w-6xl px-4 pt-8 sm:px-6 md:pt-10 lg:px-8">
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,68ch)_290px] lg:gap-16 xl:gap-24">
          <article className="min-w-0 space-y-8">
            <section
              id="for-owner"
              className="scroll-mt-[calc(var(--header-h)+1.5rem)] rounded-md border border-primary/20 bg-accent/40 p-5 md:p-6"
            >
              <h2 className="mb-3 flex items-center gap-2 text-h3 text-foreground">
                <Users className="size-5 shrink-0 text-primary" />
                للعميل والمالك: ماذا تفعل؟
              </h2>
              {guide.ownerActions.map((p) => (
                <p key={p} className="text-body leading-8">
                  {p}
                </p>
              ))}
            </section>
            <section className="rounded-md border border-destructive/20 bg-destructive-soft p-5">
              <h2 className="mb-2 flex items-center gap-2 text-body font-bold text-destructive">
                <AlertTriangle className="size-5 shrink-0" />
                متى تتوقف عن الاستخدام؟
              </h2>
              {guide.stopConditions.map((p) => (
                <p key={p} className="text-small leading-8">
                  {p}
                </p>
              ))}
            </section>
            {guide.symptoms.length > 0 && (
              <section>
                <h2 className="mb-4 text-h3 text-foreground">ما الذي قد تلاحظه؟</h2>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {guide.symptoms.map((s) => (
                    <li
                      key={s}
                      className="rounded-md border border-border bg-card px-4 py-3 text-small leading-7"
                    >
                      {s}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-caption text-muted-foreground">
                  الأعراض تساعد في توجيه الفحص؛ لا تثبت تلف مكوّن بعينه.
                </p>
              </section>
            )}
            <GuideConceptDiagram category={guide.category} />
            <Card className="p-5 md:p-6">
              <h2 className="mb-3 flex items-center gap-2 text-h3 text-foreground">
                <BookOpen className="size-5 shrink-0 text-primary" />
                معلومة تستحق التصحيح
              </h2>
              <p className="text-body leading-8 text-muted-foreground">
                {guide.correctionAr}
              </p>
            </Card>
            <section
              id="technical-guide"
              className="scroll-mt-[calc(var(--header-h)+1.5rem)]"
            >
              <h2 className="flex items-center gap-2 text-h3 text-foreground">
                <Wrench className="size-5 shrink-0 text-primary" />
                {foundational
                  ? 'الدليل بالتفصيل'
                  : 'للفني المؤهل: مسار الفحص والمعالجة'}
              </h2>
              <p className="mt-2 text-small leading-7 text-muted-foreground">
                {foundational
                  ? 'افهم المسؤوليات وحدود التدخل قبل اتخاذ أي إجراء.'
                  : 'هذه محاور مراجعة وليست تعليمات تنفيذ مستقلة. قيم الضبط وإجراءات الاختبار مرجعها دليل الطراز والمخطط والكود المحلي.'}
              </p>
              <SafetyCallout warnings={guide.safetyWarnings} />
              <GuideSteps steps={guide.steps} />
            </section>
            <GuideFaq faq={guide.faq} />
            <section
              id="guide-sources"
              className="scroll-mt-[calc(var(--header-h)+1.5rem)] rounded-md border border-border bg-card p-5 shadow-sm md:p-6"
            >
              <h2 className="mb-3 text-h3 text-foreground">
                المراجع وحدود هذا الدليل
              </h2>
              <p className="mb-5 text-small leading-7 text-muted-foreground">
                مراجعة مكتبية للمعلومات العامة؛ لا تمثل اعتماداً هندسياً للموقع.
                المصادر الخاصة بطراز معين أمثلة مرجعية، ولا تُنقل إعداداتها إلى
                طراز آخر. تعليمات المصنع والجهة المختصة مقدّمة عند التطبيق.
              </p>
              <ul className="space-y-4">
                {guide.sources.map((s) => (
                  <li key={s.url}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 py-1 text-small font-semibold text-primary hover:underline"
                    >
                      {s.title}
                      <ArrowUpRight className="size-4 shrink-0 rtl:-scale-x-100" />
                      <span className="sr-only">يفتح في نافذة جديدة</span>
                    </a>
                    <p className="mt-1 text-caption leading-6 text-muted-foreground">
                      {s.scope}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
            {guide.relatedPartCategories.length > 0 && (
              <RelatedParts
                keywords={guide.relatedPartKeywords ?? guide.keywords}
              />
            )}
          </article>
          <aside className="space-y-5 lg:sticky lg:top-[calc(var(--header-h)+1.5rem)] print:hidden">
            {/* The contents list is a desktop aid; on phones it would land after the article. */}
            <Card className="hidden p-5 lg:block">
              <nav aria-label="محتويات المقال">
                <h2 className="mb-3 text-body font-bold">في هذا الدليل</h2>
                <a
                  href="#for-owner"
                  className="block rounded px-2 py-2 text-small text-primary hover:bg-muted"
                >
                  التصرف الآمن للعميل
                </a>
                {guide.steps.map((s, i) => (
                  <a
                    key={s.key}
                    href={`#step-${s.key}`}
                    className="flex gap-2 rounded px-2 py-2 text-small text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <span className="text-primary">
                      {(i + 1).toLocaleString('ar-EG')}
                    </span>
                    {s.titleAr ?? STEP_TITLES_AR[s.key]}
                  </a>
                ))}
                <a
                  href="#guide-sources"
                  className="block rounded px-2 py-2 text-small text-primary hover:bg-muted"
                >
                  المراجع وحدود التطبيق
                </a>
              </nav>
            </Card>
            {!foundational && <GuideChecklist />}
            <Button asChild variant="outline" size="touch" className="w-full">
              <Link href="/guides">
                <ArrowLeft className="rtl:rotate-180" aria-hidden />
                العودة إلى مكتبة الأدلة
              </Link>
            </Button>
          </aside>
        </div>
        {related.length > 0 && (
          <section
            aria-labelledby="related-guides-title"
            className="mt-12 border-t border-border pt-8 md:mt-16 md:pt-10 print:hidden"
          >
            <h2 id="related-guides-title" className="text-h2 text-foreground">
              أكمل الصورة
            </h2>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((g) => {
                const [name, angle] = splitGuideTitle(g.titleAr)
                return (
                  <li key={g.slug}>
                    <Link
                      href={guideHref(g.slug)}
                      className="group flex h-full items-start gap-3 rounded-md border border-border bg-card p-4 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:p-5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-body font-bold text-foreground group-hover:text-primary">
                          {name}
                        </span>
                        {angle && (
                          <span className="mt-1 block text-small leading-6 text-muted-foreground">
                            {angle}
                          </span>
                        )}
                      </span>
                      <ArrowLeft
                        className="mt-1.5 size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary ltr:rotate-180"
                        aria-hidden
                      />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}

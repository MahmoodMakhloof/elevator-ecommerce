import Link from 'next/link'
import {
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
import { CATEGORY_LABELS_AR } from '@/content/guides/hub'
import { GuideSteps } from './GuideSteps'
import { SafetyCallout } from './SafetyCallout'
import { GuideFaq } from './GuideFaq'
import { RelatedParts } from './RelatedParts'
import { GuideJsonLd } from './GuideJsonLd'
import { GuideConceptDiagram } from './GuideConceptDiagram'
import { GuideChecklist } from './GuideChecklist'
import { GuideLocationMap } from './GuideLocationMap'
import { GuideQuick } from './GuideQuick'
import { VisitChecklist } from './VisitChecklist'
import { VISIT_GUIDE_SLUG, techPath } from '@/content/guides/tech'
import { hasGenericOwnerAction, quickOf } from '@/content/guides/quick'
const CATEGORIES = CATEGORY_LABELS_AR

export function GuideArticle({ guide }: { guide: MaintenanceGuide }) {
  const related = (guide.relatedGuides ?? [])
    .map(guideBySlug)
    .filter(Boolean) as MaintenanceGuide[]
  const foundational = guide.category === 'foundational'
  const quick = quickOf(guide.slug)
  // The same «سجّل وأبلغ» sentence sits on most guides; the quick layer replaces it, a specific one stays.
  const genericOwner = !!quick && hasGenericOwnerAction(guide.ownerActions)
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
  return (
    <div dir="rtl" className="pb-20">
      <GuideJsonLd guide={guide} />
      <header className="border-b border-border bg-surface">
        <div className="container mx-auto grid grid-cols-1 max-w-6xl items-center gap-7 px-5 py-8 md:grid-cols-[1fr_230px] md:py-12 lg:px-8">
          <div>
            <nav
              aria-label="مسار التنقل"
              className="mb-7 flex items-center gap-1 text-xs text-muted-foreground"
            >
              <Link href="/">الرئيسية</Link>
              <ChevronLeft className="size-3" />
              <Link href="/guides" className="text-primary">
                دليل الصيانة
              </Link>
              <ChevronLeft className="size-3" />
              <span>{CATEGORIES[guide.category]}</span>
            </nav>
            <p className="mb-3 text-sm font-semibold text-primary">
              {CATEGORIES[guide.category]}
            </p>
            <h1 className="text-3xl font-bold leading-[1.5] md:text-4xl">
              {guide.titleAr}
            </h1>
            <div className="mt-4 space-y-2">
              {guide.summaryAr.map((p) => (
                <p
                  key={p}
                  className="text-base leading-8 text-muted-foreground"
                >
                  {p}
                </p>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span>{minutes.toLocaleString('ar-EG-u-nu-latn')} دقائق قراءة</span>
              <span>
                تحديث المحتوى:{' '}
                <time dateTime={guide.updatedAt}>
                  {new Date(guide.updatedAt + 'T00:00:00Z').toLocaleDateString(
                    'ar-EG-u-nu-latn',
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
                className="text-primary underline underline-offset-4"
              >
                {guide.sources.length.toLocaleString('ar-EG-u-nu-latn')} مراجع ونطاق
                استخدامها
              </a>
            </div>
          </div>
          <GuideLocationMap
            zone={guide.zone}
            className="mx-auto w-full max-w-[210px] md:max-w-none"
          />
        </div>
      </header>
      <div className="container mx-auto max-w-6xl px-5 pt-8 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
          <article className="min-w-0 space-y-5">
            {guide.slug === VISIT_GUIDE_SLUG && <VisitChecklist />}
            {quick && <GuideQuick guide={guide} />}
            {!genericOwner && (
            <section
              id={quick ? 'owner-notes' : 'for-owner'}
              className="scroll-mt-28 rounded-2xl border border-primary/20 bg-accent/40 p-4"
            >
              <h2 className="mb-3 flex items-center gap-2 text-xl font-bold">
                <Users className="size-5 text-primary" />
                للعميل والمالك: ماذا تفعل؟
              </h2>
              {guide.ownerActions.map((p) => (
                <p key={p} className="leading-8">
                  {p}
                </p>
              ))}
            </section>
            )}
            <section className="rounded-2xl border border-destructive/20 bg-destructive-soft p-5">
              <h2 className="mb-2 flex items-center gap-2 font-bold text-destructive">
                <AlertTriangle className="size-5" />
                متى تتوقف عن الاستخدام؟
              </h2>
              {guide.stopConditions.map((p) => (
                <p key={p} className="text-sm leading-8">
                  {p}
                </p>
              ))}
            </section>
            {!quick && guide.symptoms.length > 0 && (
              <section>
                <h2 className="mb-4 text-xl font-bold">ما الذي قد تلاحظه؟</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {guide.symptoms.map((s) => (
                    <div
                      key={s}
                      className="rounded-xl border border-border bg-card px-4 py-3 text-sm leading-7"
                    >
                      {s}
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  الأعراض تساعد في توجيه الفحص؛ لا تثبت تلف مكوّن بعينه.
                </p>
              </section>
            )}
            {/* A general drawing: on a phone it only pushes the checks away. */}
            <div className="hidden md:block">
              <GuideConceptDiagram category={guide.category} />
            </div>
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="mb-3 flex items-center gap-2 font-bold">
                <BookOpen className="size-5 text-primary" />
                معلومة تستحق التصحيح
              </h2>
              <p className="leading-8 text-muted-foreground">
                {guide.correctionAr}
              </p>
            </section>
            <section id="technical-guide" className="scroll-mt-28">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <Wrench className="size-5 text-primary" />
                {foundational
                  ? 'الدليل بالتفصيل'
                  : 'للفني المؤهل: مسار الفحص والمعالجة'}
              </h2>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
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
              className="scroll-mt-28 rounded-2xl border border-border bg-card p-4"
            >
              <h2 className="mb-3 text-xl font-bold">
                المراجع وحدود هذا الدليل
              </h2>
              <p className="mb-5 text-sm leading-7 text-muted-foreground">
                مراجعة مكتبية للمعلومات العامة؛ لا تمثل اعتماداً هندسياً للموقع.
                المصادر الخاصة بطراز معين أمثلة مرجعية، ولا تُنقل إعداداتها إلى
                طراز آخر. تعليمات المصنع والجهة المختصة مقدّمة عند التطبيق.
              </p>
              <ul className="space-y-5">
                {guide.sources.map((s) => (
                  <li key={s.url}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                    >
                      {s.title}
                      <ArrowUpRight className="size-4 shrink-0" />
                      <span className="sr-only">يفتح في نافذة جديدة</span>
                    </a>
                    <p className="mt-1 text-xs leading-6 text-muted-foreground">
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
          <aside className="space-y-5 lg:sticky lg:top-24 print:hidden">
            <nav
              aria-label="محتويات المقال"
              className="rounded-2xl border border-border bg-card p-5"
            >
              <h2 className="mb-3 font-bold">في هذا الدليل</h2>
              <a href="#for-owner" className="block py-2 text-sm text-primary">
                التصرف الآمن للعميل
              </a>
              {techPath(guide.slug).length > 0 && (
                <a href="#tech-path" className="block py-2 text-sm text-primary">
                  ترتيب الفحص للفني
                </a>
              )}
              {guide.steps.map((s, i) => (
                <a
                  key={s.key}
                  href={`#step-${s.key}`}
                  className="flex gap-2 rounded-lg px-2 py-2 text-sm text-muted-foreground hover:bg-muted"
                >
                  <span className="text-primary">
                    {(i + 1).toLocaleString('ar-EG-u-nu-latn')}
                  </span>
                  {s.titleAr ?? STEP_TITLES_AR[s.key]}
                </a>
              ))}
              <a
                href="#guide-sources"
                className="block py-2 text-sm text-primary"
              >
                المراجع وحدود التطبيق
              </a>
            </nav>
            {!foundational && <GuideChecklist />}
            {related.length > 0 && (
              <section className="rounded-2xl border border-border bg-card p-5">
                <h2 className="mb-3 font-bold">أكمل الصورة</h2>
                <ul className="space-y-3">
                  {related.map((g) => (
                    <li key={g.slug}>
                      <Link
                        className="flex items-start gap-1 text-sm leading-6 text-primary hover:underline"
                        href={`/guides/${encodeURIComponent(g.slug)}`}
                      >
                        <ChevronLeft className="mt-1 size-4 shrink-0" />
                        {g.titleAr}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <Link
              href="/guides"
              className="block rounded-xl bg-primary px-4 py-3 text-center text-sm font-semibold text-primary-foreground"
            >
              العودة إلى مكتبة الأدلة
            </Link>
          </aside>
        </div>
      </div>
    </div>
  )
}

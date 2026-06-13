import Link from 'next/link'
import type { MaintenanceGuide } from '@/content/guides/types'
import { guideBySlug } from '@/content/guides'
import { GuideSteps } from './GuideSteps'
import { SafetyCallout } from './SafetyCallout'
import { GuideFaq } from './GuideFaq'
import { RelatedParts } from './RelatedParts'
import { GuideJsonLd } from './GuideJsonLd'

export function GuideArticle({ guide }: { guide: MaintenanceGuide }) {
  const related = (guide.relatedGuides ?? []).map(guideBySlug).filter(Boolean) as MaintenanceGuide[]
  return (
    <article dir="rtl" className="mx-auto max-w-3xl px-4 py-10">
      <GuideJsonLd guide={guide} />
      <nav className="mb-4 text-sm text-muted-foreground">
        <Link href="/" className="hover:underline">الرئيسية</Link>
        {' / '}
        <Link href="/دليل-صيانة-المصاعد" className="hover:underline">دليل صيانة المصاعد</Link>
      </nav>

      <h1 className="mb-4 text-2xl font-extrabold leading-relaxed md:text-3xl">{guide.titleAr}</h1>
      {guide.summaryAr.map((p, i) => (
        <p key={i} className="mb-3 leading-8 text-muted-foreground">{p}</p>
      ))}

      <section className="mt-8">
        <h2 className="mb-3 text-xl font-bold">أعراض العطل</h2>
        <ul className="list-disc space-y-1 pr-6 leading-8 text-muted-foreground">
          {guide.symptoms.map((s, i) => <li key={i}>{s}</li>)}
        </ul>
      </section>

      <SafetyCallout warnings={guide.safetyWarnings} />

      <section className="mt-8">
        <h2 className="mb-4 text-xl font-bold">
          {guide.category === 'foundational' ? 'الشرح بالتفصيل' : 'خطوات التشخيص والإصلاح'}
        </h2>
        <GuideSteps steps={guide.steps} />
      </section>

      <RelatedParts keywords={guide.relatedPartKeywords ?? guide.keywords} />
      <GuideFaq faq={guide.faq} />

      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-xl font-bold">أدلّة مرتبطة</h2>
          <ul className="space-y-1">
            {related.map((g) => (
              <li key={g.slug}>
                <Link href={`/دليل-صيانة-المصاعد/${encodeURIComponent(g.slug)}`} className="text-primary hover:underline">
                  {g.titleAr}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}

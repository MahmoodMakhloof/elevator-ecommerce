import type { MaintenanceGuide } from '@/content/guides/types'
import { STEP_TITLES_AR } from '@/content/guides/types'

const SITE = 'https://montralift.com'
const HUB_PATH = '/دليل-صيانة-المصاعد'

export function GuideJsonLd({ guide }: { guide: MaintenanceGuide }) {
  const url = `${SITE}${HUB_PATH}/${encodeURIComponent(guide.slug)}`
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'TechArticle',
      headline: guide.titleAr,
      description: guide.metaDescriptionAr,
      inLanguage: 'ar',
      dateModified: guide.updatedAt,
      author: { '@type': 'Organization', name: 'Montra' },
      publisher: { '@type': 'Organization', name: 'Montra', url: SITE },
      mainEntityOfPage: url,
      keywords: guide.keywords.join(', '),
    },
    {
      '@type': 'HowTo',
      name: `إصلاح ${guide.titleAr}`,
      inLanguage: 'ar',
      step: guide.steps.map((s, i) => ({
        '@type': 'HowToStep',
        position: i + 1,
        name: s.titleAr ?? STEP_TITLES_AR[s.key],
        text: [...(s.body ?? []), ...(s.list?.items ?? [])].join(' '),
      })),
    },
    {
      '@type': 'FAQPage',
      mainEntity: guide.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: SITE },
        { '@type': 'ListItem', position: 2, name: 'دليل صيانة المصاعد', item: `${SITE}${HUB_PATH}` },
        { '@type': 'ListItem', position: 3, name: guide.titleAr, item: url },
      ],
    },
  ]
  const json = { '@context': 'https://schema.org', '@graph': graph }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }} />
}

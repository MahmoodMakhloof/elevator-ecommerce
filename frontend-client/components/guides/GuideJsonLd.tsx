import type { MaintenanceGuide } from '@/content/guides/types'
import { serializeJsonLd } from '@/lib/seo/json-ld'
import { SITE_URL } from '@/lib/seo/site'

const SITE = SITE_URL
const HUB_PATH = '/guides'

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
      citation: guide.sources.map((s) => s.url),
      image: `${SITE}/images/guides/guides-og.png`,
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
        {
          '@type': 'ListItem',
          position: 2,
          name: 'دليل صيانة المصاعد',
          item: `${SITE}${HUB_PATH}`,
        },
        { '@type': 'ListItem', position: 3, name: guide.titleAr, item: url },
      ],
    },
  ]
  const json = { '@context': 'https://schema.org', '@graph': graph }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: serializeJsonLd(json),
      }}
    />
  )
}

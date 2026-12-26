import { cardOf } from '@/content/guides/cards'
import type { MaintenanceGuide } from '@/content/guides/types'
import { serializeJsonLd } from '@/lib/seo/json-ld'
import { SITE_URL } from '@/lib/seo/site'
import { partPicture } from './guide-data'

const HUB = `${SITE_URL}/guides`

/** The article, its questions, its place in the guide, and the 3D model it is taught on. */
export function GuideJsonLd({ guide, image }: { guide: MaintenanceGuide; /** Key of the 3D model on the page. */ image?: string }) {
  const url = `${HUB}/${encodeURIComponent(guide.slug)}`
  const picture = image && `${SITE_URL}${partPicture(image)}`
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'TechArticle',
      headline: guide.titleAr,
      description: guide.metaDescriptionAr,
      inLanguage: 'ar',
      dateModified: guide.updatedAt,
      author: { '@type': 'Organization', name: 'Montra', url: SITE_URL },
      publisher: { '@type': 'Organization', name: 'Montra', url: SITE_URL },
      mainEntityOfPage: url,
      isPartOf: { '@type': 'CollectionPage', name: 'دليل صيانة المصاعد', url: HUB },
      keywords: guide.keywords.join(', '),
      citation: guide.sources.map((s) => s.url),
      image: [ogPicture(guide.slug), ...(picture ? [picture] : [])],
      ...(image ? { associatedMedia: { '@type': '3DModel', name: guide.componentNameEn ?? guide.titleAr, image: picture, encoding: [{ '@type': 'MediaObject', contentUrl: `${SITE_URL}/models/guides/${image}.glb`, encodingFormat: 'model/gltf-binary' }] } } : {}),
    },
    { '@type': 'FAQPage', mainEntity: guide.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: 'دليل صيانة المصاعد', item: HUB },
        { '@type': 'ListItem', position: 3, name: guide.titleAr, item: url },
      ],
    },
  ]
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd({ '@context': 'https://schema.org', '@graph': graph }) }} />
}

/** The card shown when a guide is shared (tools/guide-models/cards.py). */
export const ogPicture = (slug: string) => `${SITE_URL}/images/guides/og/${cardOf(slug)}.jpg`

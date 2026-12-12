import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { allGuideSlugs, guideBySlug } from '@/content/guides'
import { GuideArticle } from '@/components/guides/GuideArticle'
import { SITE_URL } from '@/lib/seo/site'

export const dynamicParams = false

export function generateStaticParams() {
  return allGuideSlugs().map((slug) => ({ slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const guide = guideBySlug(decodeURIComponent(slug))
  if (!guide) return {}
  const url = `${SITE_URL}/guides/${encodeURIComponent(guide.slug)}`
  return {
    title: guide.metaTitleAr,
    description: guide.metaDescriptionAr,
    keywords: guide.keywords,
    alternates: { canonical: url },
    openGraph: {
      title: guide.metaTitleAr,
      description: guide.metaDescriptionAr,
      url,
      type: 'article',
      locale: 'ar_EG',
      siteName: 'Montra',
      images: [
        {
          url: '/images/guides/guides-og.png',
          width: 1200,
          height: 630,
          alt: guide.titleAr,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: guide.metaTitleAr,
      description: guide.metaDescriptionAr,
    },
  }
}

export default async function GuidePage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const guide = guideBySlug(decodeURIComponent(slug))
  if (!guide) notFound()
  return <GuideArticle guide={guide} />
}

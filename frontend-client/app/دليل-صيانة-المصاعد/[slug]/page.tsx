import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { allGuideSlugs, guideBySlug } from '@/content/guides'
import { GuideArticle } from '@/components/guides/GuideArticle'

export function generateStaticParams() {
  return allGuideSlugs().map((slug) => ({ slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const guide = guideBySlug(decodeURIComponent(slug))
  if (!guide) return {}
  const url = `https://montralift.com/دليل-صيانة-المصاعد/${encodeURIComponent(guide.slug)}`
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
    },
    twitter: { card: 'summary_large_image', title: guide.metaTitleAr, description: guide.metaDescriptionAr },
  }
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const guide = guideBySlug(decodeURIComponent(slug))
  if (!guide) notFound()
  return <GuideArticle guide={guide} />
}

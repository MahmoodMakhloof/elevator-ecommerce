import type { MetadataRoute } from 'next'
import { ALL_GUIDES } from '@/content/guides'

const SITE = 'https://montralift.com'

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPaths = ['', '/items', '/about', '/how-it-works', '/warranty', '/دليل-صيانة-المصاعد']
  const staticEntries = staticPaths.map((p) => ({ url: `${SITE}${p}`, changeFrequency: 'weekly' as const, priority: p === '' ? 1 : 0.7 }))
  const guideEntries = ALL_GUIDES.map((g) => ({
    url: `${SITE}/دليل-صيانة-المصاعد/${encodeURIComponent(g.slug)}`,
    lastModified: g.updatedAt,
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  }))
  return [...staticEntries, ...guideEntries]
}

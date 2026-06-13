import type { MetadataRoute } from 'next'
import { ALL_GUIDES } from '@/content/guides'
import { fetchBlogPosts } from '@/lib/blog/api'

const SITE = 'https://montralift.com'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPaths = ['', '/items', '/about', '/how-it-works', '/warranty', '/guides', '/blog']
  const staticEntries = staticPaths.map((p) => ({ url: `${SITE}${p}`, changeFrequency: 'weekly' as const, priority: p === '' ? 1 : 0.7 }))
  const guideEntries = ALL_GUIDES.map((g) => ({
    url: `${SITE}/guides/${encodeURIComponent(g.slug)}`,
    lastModified: g.updatedAt,
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  }))

  const { items: posts } = await fetchBlogPosts({ limit: 100 })
  const blogEntries = posts.map((p) => ({
    url: `${SITE}/blog/${encodeURIComponent(p.slug)}`,
    lastModified: p.updatedAt,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }))

  return [...staticEntries, ...guideEntries, ...blogEntries]
}

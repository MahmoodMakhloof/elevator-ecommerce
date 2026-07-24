import type { MetadataRoute } from 'next'
import { ALL_GUIDES } from '@/content/guides'
import { fetchBlogPosts } from '@/lib/blog/api'
import { fetchAllItemsForSitemap } from '@/lib/catalog/server'

const SITE = 'https://montralift.com'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPaths = ['', '/items', '/categories', '/about', '/how-it-works', '/warranty', '/guides', '/blog']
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

  // Product detail pages — the bulk of indexable catalog surface. Degrades to
  // an empty list if the API is unreachable so the sitemap never 500s.
  const items = await fetchAllItemsForSitemap()
  const itemEntries = items.map((it) => ({
    // Prefer the SEO slug; fall back to id for any item not yet backfilled.
    url: `${SITE}/items/${encodeURIComponent(it.slug || it.id)}`,
    ...(it.updatedAt ? { lastModified: it.updatedAt } : {}),
    changeFrequency: 'weekly' as const,
    priority: 0.6,
  }))

  return [...staticEntries, ...guideEntries, ...blogEntries, ...itemEntries]
}

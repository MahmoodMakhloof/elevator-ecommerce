import type { MetadataRoute } from 'next'
import { ALL_GUIDES } from '@/content/guides'
import { PRICE_SCENARIOS, scenarioPath } from '@/content/calculator'
import { fetchBlogPosts } from '@/lib/blog/api'
import { fetchAllCategories, fetchAllItemsForSitemap } from '@/lib/catalog/server'
import { fetchCompletedProjects } from '@/lib/trust/server'

const SITE = 'https://montralift.com'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPaths = ['', '/prices', '/items', '/categories', '/about', '/how-it-works', '/warranty', '/guides', '/blog', '/studio', '/terms', '/privacy']
  const staticEntries = staticPaths.map((p) => ({ url: `${SITE}${p}`, changeFrequency: 'weekly' as const, priority: p === '' ? 1 : 0.7 }))

  // Service landing pages — the platform is supply + installation + maintenance,
  // not just a parts store.
  const servicePaths = ['/services', '/services/installation', '/services/maintenance']
  const serviceEntries = servicePaths.map((p) => ({
    url: `${SITE}${p}`,
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  }))
  // Price calculator + its scenario pages ("سعر اسانسير عمارة 4 أدوار"…).
  const calculatorEntries = ['/elevator-price-calculator', ...PRICE_SCENARIOS.map((s) => scenarioPath(s.slug))].map((p) => ({
    url: `${SITE}${p}`,
    changeFrequency: 'weekly' as const,
    priority: p === '/elevator-price-calculator' ? 0.9 : 0.8,
  }))
  const guideEntries = ALL_GUIDES.map((g) => ({
    url: `${SITE}/guides/${encodeURIComponent(g.slug)}`,
    lastModified: g.updatedAt,
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  }))

  // Category landing pages, top-level AND sub — the subcategories are where the
  // products and the high-intent queries are ("ماكينات جير", "كونتاكتورات").
  const categories = await fetchAllCategories().catch(() => [])
  const categoryEntries = categories.map((c) => ({
    url: `${SITE}/categories/${encodeURIComponent(c.slug)}`,
    changeFrequency: 'weekly' as const,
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

  // Projects gallery: listed only while it has published projects (the page
  // 404s when empty).
  const projects = await fetchCompletedProjects()
  const projectEntries = projects.length
    ? [
        { url: `${SITE}/projects-gallery`, changeFrequency: 'monthly' as const, priority: 0.6 },
        ...projects.map((p) => ({
          url: `${SITE}/projects-gallery/${encodeURIComponent(p.id)}`,
          changeFrequency: 'monthly' as const,
          priority: 0.5,
        })),
      ]
    : []

  return [...staticEntries, ...serviceEntries, ...calculatorEntries, ...categoryEntries, ...guideEntries, ...blogEntries, ...projectEntries, ...itemEntries]
}

import type { MetadataRoute } from 'next'
import { ALL_GUIDES } from '@/content/guides'
import { ELEVATOR_MODEL, lessonOf } from '@/content/guides/lessons'
import { PRICE_SCENARIOS, scenarioPath } from '@/content/calculator'
import { fetchBlogPosts } from '@/lib/blog/api'
import { fullImageUrl } from '@/lib/blog/localize'
import { choicePath } from '@/lib/catalog/choices'
import { fetchAllCategories, fetchAllItemsForSitemap, fetchBrands, fetchShelves } from '@/lib/catalog/server'
import { MIN_INDEXABLE_PRODUCTS } from '@/lib/seo/brand'
import { fetchCompletedProjects } from '@/lib/trust/server'
import { fetchPublicTraderSlugs } from '@/lib/traders/server'
import { fetchUsedSitemap } from '@/lib/used/server'
import { fetchProvidersSitemap } from './technicians/_lib/server'
import { fetchFaultPaths } from '@/lib/fault-codes/api'
import { faultSitemapEntries } from '@/lib/fault-codes/seo'
import { fetchFromApi } from '@/lib/api/server'
import { OPEN_PILOT, isHrefOpen, parsePilot } from '@/lib/pilot'
import { publicImageUrl } from '@/lib/media/trimmed'
import { SITE_URL } from '@/lib/seo/site'

const SITE = SITE_URL

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPaths = ['', '/prices', '/items', '/categories', '/about', '/contact', '/how-it-works', '/warranty', '/join', '/need', '/guides', '/blog', '/studio', '/projects/tool', '/terms', '/privacy']
  // The open market landing: the main way to buy outside the Egypt-only store.
  const marketEntries = [{ url: `${SITE}/market`, changeFrequency: 'daily' as const, priority: 0.9 }]
  const staticEntries = staticPaths.map((p) => ({ url: `${SITE}${p}`, changeFrequency: 'weekly' as const, priority: p === '' ? 1 : 0.7 }))

  // Service landing pages — parts, installation and maintenance as an open
  // market (verified providers send offers), plus the offers request itself.
  // /services/book is a redirect now and stays out. /technicians/request is
  // disallowed in robots.ts, so listing it here only produced a
  // "submitted URL blocked by robots.txt" warning in Search Console.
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
  // Each part's own pictures (rendered from its 3D model): whole, then taken apart. Search engines index both.
  const guidePicture = (name: string) => `${SITE}/images/guides/3d/${name}.webp`
  const guideEntries = ALL_GUIDES.map((g) => {
    const key = lessonOf(g.slug)?.model.key
    return {
      url: `${SITE}/guides/${encodeURIComponent(g.slug)}`,
      lastModified: g.updatedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
      images: key ? [guidePicture(key), guidePicture(`${key}-parts`)] : [guidePicture(ELEVATOR_MODEL.key)],
    }
  })

  // Category landing pages, top-level AND sub — the subcategories are where the
  // products and the high-intent queries are ("ماكينات جير", "كونتاكتورات").
  const [categories, shelves] = await Promise.all([fetchAllCategories().catch(() => []), fetchShelves()])
  // When a product of the shelf last changed: nothing else on its page is news.
  const changed = new Map(shelves.map((s) => [s.shelf, s.updatedAt]))
  const categoryEntries = categories.map((c) => ({
    url: `${SITE}/categories/${encodeURIComponent(c.slug)}`,
    ...(changed.has(c.slug) ? { lastModified: changed.get(c.slug)! } : {}),
    changeFrequency: 'weekly' as const,
    priority: 0.8,
    // The part's own picture, rendered from our model of it.
    ...(c.image?.includes('/images/categories/') ? { images: [publicImageUrl(c.image, SITE)] } : {}),
  }))
  // The ways each shelf is asked for («ماكينة أسانسير إيطالي», «كونتاكتور 50 أمبير»). A maker with a page of its own is there already.
  const choiceEntries = shelves.flatMap((s) =>
    s.facets
      .filter((f) => !f.brandPage)
      .map((f) => ({ url: `${SITE}${choicePath(s.shelf, f)}`, lastModified: f.updatedAt, changeFrequency: 'weekly' as const, priority: 0.8 })),
  )

  // Brand landing pages ("ماكينة مونتناري"): the hub plus every brand with a
  // range big enough to index — the smaller ones are noindex.
  const brands = await fetchBrands()
  // A maker's page is news when one of its products is: the latest of its choices on the shelves.
  const brandChanged = new Map<string, string>()
  for (const f of shelves.flatMap((s) => s.facets))
    if (f.kind === 'brand' && f.updatedAt && f.updatedAt > (brandChanged.get(f.slug) ?? '')) brandChanged.set(f.slug, f.updatedAt)
  const brandEntries = brands.length
    ? [
        { url: `${SITE}/brands`, changeFrequency: 'weekly' as const, priority: 0.7 },
        ...brands
          .filter((b) => b.productCount >= MIN_INDEXABLE_PRODUCTS)
          .map((b) => ({
            url: `${SITE}/brands/${encodeURIComponent(b.slug)}`,
            ...(brandChanged.has(b.slug) ? { lastModified: brandChanged.get(b.slug)! } : {}),
            changeFrequency: 'weekly' as const,
            priority: 0.8,
          })),
      ]
    : []

  // The API caps a page at 50 posts, so read every page instead of asking for
  // 100 and silently getting the newest 50.
  const posts = await fetchAllBlogPosts()
  const blogEntries = posts.map((p) => ({
    url: `${SITE}/blog/${encodeURIComponent(p.slug)}`,
    lastModified: p.updatedAt,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
    // Our own pictures only: product photos are not original yet, so they stay out.
    ...(p.coverImage ? { images: [fullImageUrl(p.coverImage, { absolute: true })] } : {}),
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
    // The product's photo, at the address the page itself gives: people look for a part by its picture.
    ...(it.image?.includes('/uploads/') ? { images: [publicImageUrl(it.image, SITE)] } : {}),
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

  // Public trader profiles (no contact data; see app/traders/[slug]).
  const traders = await fetchPublicTraderSlugs()
  const traderEntries = traders.map((t) => ({
    url: `${SITE}/traders/${encodeURIComponent(t.slug)}`,
    ...(t.updatedAt ? { lastModified: t.updatedAt } : {}),
    changeFrequency: 'weekly' as const,
    priority: 0.6,
  }))

  // Used market (سوق المستعمل): the hub and every visible listing (no contact data on the page).
  const usedRows = await fetchUsedSitemap()
  const usedEntries = [
    { url: `${SITE}/used`, changeFrequency: 'daily' as const, priority: 0.8 },
    ...usedRows.map((r) => ({ url: `${SITE}/used/${r.id}`, lastModified: r.updatedAt, changeFrequency: 'weekly' as const, priority: 0.6 })),
  ]

  // PROVIDERS: directory of verified technicians/companies and each public profile (no phones on the page).
  const providerRows = await fetchProvidersSitemap()
  const providerEntries = [
    { url: `${SITE}/technicians`, changeFrequency: 'daily' as const, priority: 0.8 },
    ...providerRows.map((r) => ({ url: `${SITE}/technicians/${r.id}`, lastModified: r.updatedAt, changeFrequency: 'weekly' as const, priority: 0.6 })),
  ]

  // Fault-code library: reviewed codes only, and nothing while it is empty (growth item 3).
  const faultEntries = faultSitemapEntries(await fetchFaultPaths())

  // Pilot: sections hidden from the site are left out of the sitemap too (docs/PILOT.md).
  const pilot = await fetchFromApi<unknown>('/public/pilot', undefined, { revalidate: 300 }).then(parsePilot).catch(() => OPEN_PILOT)
  const all = [...staticEntries, ...faultEntries, ...marketEntries, ...usedEntries, ...providerEntries, ...serviceEntries, ...calculatorEntries, ...categoryEntries, ...choiceEntries, ...brandEntries, ...guideEntries, ...blogEntries, ...projectEntries, ...traderEntries, ...itemEntries]
  return all.filter((e) => isHrefOpen(pilot, e.url.startsWith(SITE) ? e.url.slice(SITE.length) || '/' : e.url))
}

async function fetchAllBlogPosts() {
  const first = await fetchBlogPosts({ limit: 50, page: 1 })
  const all = [...first.items]
  // Bounded so a bad `pages` value can never loop the sitemap build.
  for (let page = 2; page <= Math.min(first.pages, 40); page++) {
    const next = await fetchBlogPosts({ limit: 50, page })
    if (!next.items.length) break
    all.push(...next.items)
  }
  return all
}

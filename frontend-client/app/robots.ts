import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/seo/site'

export default function robots(): MetadataRoute.Robots {
  return {
    // The free BOM tool is public (home card, header) though it sits under /projects/.
    rules: { userAgent: '*', allow: ['/', '/projects/tool'], disallow: [
        '/api/',
        // Signed trader reply links: private, one per trader and request.
        '/r/',
        // Signed customer tracking links.
        '/t/',
        '/admin',
        // Account-only areas: nothing here is useful in a search result, and
        // crawling them burns budget that belongs to the catalogue.
        '/checkout',
        '/cart',
        '/profile',
        '/wallet',
        '/orders',
        '/returns',
        '/support',
        '/invoice',
        '/favorites',
        '/notifications',
        '/rewards',
        // More account-only lists (SEO review 2026-12-21): they rendered an empty
        // shell to crawlers with no noindex.
        '/maintenance',
        '/service-requests',
        '/requests',
        '/market/requests',
        '/market/chat',
        '/studio/designs',
        // Exact page and its subtree only: a bare '/projects' prefix also
        // matched the public portfolio at /projects-gallery.
        '/projects$',
        '/projects/',
        // PROVIDERS: provider dashboard and the customer's own technician requests.
        '/provider',
        '/technicians/jobs',
        '/technicians/request',
        '/cabin-orders',
        // TENDERS: the customer's own tenders and the create form (bidders use /provider).
        '/tenders',
        // USED-MARKET: account-only pages (the hub, listings and seller pages stay public).
        '/used/new',
        '/used/mine',
        '/used/favorites',
        '/used/contacts',
        '/used/wanted',
        '/enter',
        '/login',
        '/register',
        '/reset-password',
        '/forgot-password',
      ] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}

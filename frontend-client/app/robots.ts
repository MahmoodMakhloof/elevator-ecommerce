import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: [
        '/api/',
        '/admin',
        // Account-only areas: nothing here is useful in a search result, and
        // crawling them burns budget that belongs to the catalogue.
        '/checkout',
        '/cart',
        '/account',
        '/profile',
        '/wallet',
        '/orders',
        '/returns',
        '/support',
        '/invoice',
        '/favorites',
        '/rewards',
        // Not a bare '/projects': robots rules are prefix matches, so that would
        // also block the public '/projects-gallery'. '$' anchors the end of the
        // URL (RFC 9309, Google, Bing), and '/projects/' covers the account
        // detail pages. A crawler that ignores '$' only loses the block on the
        // bare list page (itself behind login) — never the gallery.
        '/projects$',
        '/projects/',
        '/project-orders',
        '/cabin-orders',
        '/login',
        '/register',
        '/reset-password',
        '/forgot-password',
      ] },
    sitemap: 'https://montralift.com/sitemap.xml',
  }
}

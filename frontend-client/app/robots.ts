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
        '/projects',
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

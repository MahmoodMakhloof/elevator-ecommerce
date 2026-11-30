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
        '/profile',
        '/wallet',
        '/orders',
        '/returns',
        '/support',
        '/invoice',
        '/favorites',
        '/notifications',
        '/rewards',
        // Exact page and its subtree only: a bare '/projects' prefix also
        // matched the public portfolio at /projects-gallery.
        '/projects$',
        '/projects/',
        '/project-orders',
        // PROVIDERS: provider dashboard and the customer's own technician requests.
        '/provider',
        '/technicians/jobs',
        '/technicians/request',
        '/cabin-orders',
        '/login',
        '/register',
        '/reset-password',
        '/forgot-password',
      ] },
    sitemap: 'https://montralift.com/sitemap.xml',
  }
}

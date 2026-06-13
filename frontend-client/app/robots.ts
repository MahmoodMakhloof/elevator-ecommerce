import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/admin', '/checkout', '/cart', '/profile', '/wallet'] },
    sitemap: 'https://montralift.com/sitemap.xml',
  }
}

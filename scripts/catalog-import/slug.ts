import { createHash } from 'node:crypto'

export const normalizeProductUrl = (url: string): string => {
  const u = new URL(url)
  u.searchParams.delete('limit')
  u.searchParams.delete('sort')
  u.searchParams.delete('order')
  u.searchParams.delete('page')
  // The same product is linked with and without a `path` breadcrumb param; keeping it
  // would treat one product as up to five distinct ones.
  u.searchParams.delete('path')
  u.searchParams.delete('manufacturer_id')
  u.hash = ''
  const qs = u.searchParams.toString()
  return `${u.origin}${u.pathname}${qs ? `?${decodeURIComponent(qs)}` : ''}`
}

export const slugify = (input: string): string =>
  input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export const slugFromProductUrl = (url: string): string => {
  const normalized = normalizeProductUrl(url)
  const u = new URL(normalized)
  const productId = u.searchParams.get('product_id')
  if (productId) return `product-${productId}`
  const segment = decodeURIComponent(u.pathname).replace(/^\/+|\/+$/g, '')
  const cleaned = slugify(segment).replace(/-ar$/, '')
  if (cleaned.length > 0) return cleaned
  // Arabic-only paths slugify to nothing. Hash the WHOLE normalised URL rather than a
  // prefix of the path bytes — a 6-byte prefix collided across 149 distinct URLs that
  // merely shared an Arabic first word.
  return `product-${createHash('sha1').update(normalized).digest('hex').slice(0, 12)}`
}

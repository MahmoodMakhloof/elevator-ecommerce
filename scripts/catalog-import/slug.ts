export const normalizeProductUrl = (url: string): string => {
  const u = new URL(url)
  u.searchParams.delete('limit')
  u.searchParams.delete('sort')
  u.searchParams.delete('order')
  u.searchParams.delete('page')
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
  return cleaned.length > 0 ? cleaned : `product-${Buffer.from(segment).toString('hex').slice(0, 12)}`
}

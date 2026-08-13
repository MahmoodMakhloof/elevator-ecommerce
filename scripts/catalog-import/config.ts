import { resolve } from 'node:path'

const ROOT = resolve(__dirname, '../..')
const DATA = resolve(ROOT, 'catalog-data')

export const PATHS = {
  root: ROOT,
  data: DATA,
  raw: resolve(DATA, 'raw'),
  pages: resolve(DATA, 'raw/pages'),
  media: resolve(DATA, 'media'),
  mediaProducts: resolve(DATA, 'media/products'),
  mediaExternal: resolve(DATA, 'media/external'),
  mediaBrands: resolve(DATA, 'media/brands'),
  excel: resolve(DATA, 'excel'),
  categoryTree: resolve(DATA, 'raw/category-tree.json'),
  listings: resolve(DATA, 'raw/listings.jsonl'),
  sitemapImages: resolve(DATA, 'raw/sitemap-images.json'),
  productsRaw: resolve(DATA, 'raw/products.raw.jsonl'),
  families: resolve(DATA, 'raw/families.jsonl'),
  enriched: resolve(DATA, 'raw/products.enriched.jsonl'),
  curated: resolve(DATA, 'raw/products.curated.jsonl'),
  curatedCategories: resolve(DATA, 'raw/categories.curated.json'),
  curationReport: resolve(DATA, 'raw/curation-report.json'),
  images: resolve(DATA, 'raw/images.jsonl'),
  // Outside raw/ (which is gitignored scratch): this is the seeder's input, the
  // brand equivalent of the committed workbook, so a deploy never has to re-scrape.
  curatedBrands: resolve(DATA, 'brands.json'),
  failures: resolve(DATA, 'raw/failures.jsonl'),
  workbook: resolve(DATA, 'excel/montra-catalog.xlsx'),
} as const

export const CRAWL = {
  origin: 'https://egylifts.com',
  userAgent: 'MontraCatalogBot/1.0 (+https://montralift.com)',
  minIntervalMs: 1000,
  maxRetries: 3,
  timeoutMs: 30_000,
} as const

export const GEMINI_MODEL = 'gemini-2.5-flash'

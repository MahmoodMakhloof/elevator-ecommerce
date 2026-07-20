import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import * as XLSX from 'xlsx'

export interface CategoryRow {
  slug: string; name: string; nameAr: string; description: string; descriptionAr: string
  parentSlug: string; level: number; order: number; image: string; sourcePath: string
}

export interface ProductRow {
  slug: string; sku: string; sourceUrl: string; sourceProductId: string
  name: string; nameAr: string; description: string; descriptionAr: string
  brand: string; categorySlug: string; familySlug: string
  specifications: string; images: string
  metaTitle: string; metaTitleAr: string; metaDescription: string; metaDescriptionAr: string
  keywords: string; scrapedPriceEGP: number | string; sourceStock: number | string; scrapedAt: string
}

export const readWorkbook = (path: string): { categories: CategoryRow[]; products: ProductRow[] } => {
  const book = XLSX.readFile(path)
  return {
    categories: XLSX.utils.sheet_to_json<CategoryRow>(book.Sheets.Categories),
    products: XLSX.utils.sheet_to_json<ProductRow>(book.Sheets.Products),
  }
}

/** Topological order so a parent always exists before its children are inserted. */
export const sortCategoriesParentFirst = (rows: CategoryRow[]): CategoryRow[] => {
  const remaining = [...rows]
  const placed = new Set<string>()
  const sorted: CategoryRow[] = []
  while (remaining.length > 0) {
    const ready = remaining.filter((c) => !c.parentSlug || placed.has(c.parentSlug))
    if (ready.length === 0) {
      throw new Error(`category cycle or missing parent among: ${remaining.map((c) => c.slug).join(', ')}`)
    }
    for (const c of ready) { sorted.push(c); placed.add(c.slug) }
    for (const c of ready) remaining.splice(remaining.indexOf(c), 1)
  }
  return sorted
}

export const validateRows = (categories: CategoryRow[], products: ProductRow[]): string[] => {
  const errors: string[] = []
  const catSlugs = new Set(categories.map((c) => c.slug))

  const seenCat = new Set<string>()
  for (const c of categories) {
    if (!c.slug) errors.push('category with a blank slug')
    if (seenCat.has(c.slug)) errors.push(`duplicate category slug: ${c.slug}`)
    seenCat.add(c.slug)
    if (c.parentSlug && !catSlugs.has(c.parentSlug)) {
      errors.push(`category ${c.slug} references unknown parent: ${c.parentSlug}`)
    }
  }

  const seenProd = new Set<string>()
  for (const p of products) {
    if (!p.slug) errors.push('product with a blank slug')
    if (seenProd.has(p.slug)) errors.push(`duplicate product slug: ${p.slug}`)
    seenProd.add(p.slug)
    if (!p.name && !p.nameAr) errors.push(`product ${p.slug} is missing both name and nameAr`)
    if (!catSlugs.has(p.categorySlug)) {
      errors.push(`product ${p.slug} references unknown category: ${p.categorySlug}`)
    }
    for (const [field, raw] of [['specifications', p.specifications], ['images', p.images]] as const) {
      try { JSON.parse(raw || (field === 'images' ? '[]' : '{}')) } catch {
        errors.push(`product ${p.slug} has invalid JSON in ${field}`)
      }
    }
  }
  return errors
}

/** Refuses a wipe that would orphan real transaction history. */
export const assertSafeToWipe = async (prisma: PrismaClient): Promise<void> => {
  const [orderItems, listings] = await Promise.all([
    prisma.orderItem.count(),
    prisma.supplierListing.count(),
  ])
  if (orderItems > 0 || listings > 0) {
    throw new Error(
      `refusing --wipe: ${orderItems} order items and ${listings} supplier listings reference existing items. ` +
      'Delete or migrate them explicitly first.',
    )
  }
}

const confirm = async (expected: string): Promise<boolean> => {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await new Promise<string>((r) => rl.question(`Type "${expected}" to continue: `, r))
  rl.close()
  return answer.trim() === expected
}

export const seedCatalog = async (opts: { workbook: string; wipe: boolean }): Promise<void> => {
  if (!existsSync(opts.workbook)) throw new Error(`workbook not found: ${opts.workbook}`)
  const prisma = new PrismaClient()
  try {
    const { categories, products } = readWorkbook(opts.workbook)
    const errors = validateRows(categories, products)
    if (errors.length > 0) {
      console.error(`workbook validation failed with ${errors.length} error(s):`)
      for (const e of errors.slice(0, 25)) console.error(`  - ${e}`)
      throw new Error('aborting before any database mutation')
    }
    console.log(`validated ${categories.length} categories and ${products.length} products`)

    if (opts.wipe) {
      await assertSafeToWipe(prisma)
      if (!(await confirm('WIPE CATALOG'))) throw new Error('wipe not confirmed — aborting')
      await prisma.item.deleteMany({})
      await prisma.category.deleteMany({})
      console.log('existing catalog deleted')
    }

    const idBySlug = new Map<string, string>()
    for (const c of sortCategoriesParentFirst(categories)) {
      const parentId = c.parentSlug ? idBySlug.get(c.parentSlug) : undefined
      const saved = await prisma.category.upsert({
        where: { slug: c.slug },
        update: {
          name: c.name, nameAr: c.nameAr, description: c.description || null,
          descriptionAr: c.descriptionAr || null, parentId: parentId ?? null,
          order: Number(c.order) || 0, image: c.image || null,
        },
        create: {
          slug: c.slug, name: c.name, nameAr: c.nameAr,
          description: c.description || null, descriptionAr: c.descriptionAr || null,
          parentId: parentId ?? null, order: Number(c.order) || 0, image: c.image || null,
        },
      })
      idBySlug.set(c.slug, saved.id)
    }
    console.log(`seeded ${idBySlug.size} categories`)

    let created = 0
    for (const p of products) {
      const categoryId = idBySlug.get(p.categorySlug)
      if (!categoryId) continue
      const existing = await prisma.item.findFirst({ where: { name: p.name, categoryId } })
      const data = {
        name: p.name || p.nameAr,
        nameAr: p.nameAr || null,
        description: p.description || null,
        descriptionAr: p.descriptionAr || null,
        categoryId,
        brand: p.brand || null,
        specifications: JSON.parse(p.specifications || '{}'),
        images: JSON.parse(p.images || '[]'),
      }
      if (existing) await prisma.item.update({ where: { id: existing.id }, data })
      else { await prisma.item.create({ data }); created++ }
    }
    console.log(`seeded ${products.length} items (${created} newly created)`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  const workbook = process.env.CATALOG_WORKBOOK
    ?? resolve(__dirname, '../../catalog-data/excel/montra-catalog.xlsx')
  void seedCatalog({ workbook, wipe: process.argv.includes('--wipe') }).catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
}

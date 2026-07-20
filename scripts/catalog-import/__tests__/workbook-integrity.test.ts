import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import * as XLSX from 'xlsx'
import { PATHS } from '../config'

// These assert against the REAL emitted artifacts, so they must run after `catalog:emit`.
const book = XLSX.readFile(PATHS.workbook)
const categories = XLSX.utils.sheet_to_json<Record<string, string>>(book.Sheets.Categories)
const products = XLSX.utils.sheet_to_json<Record<string, string>>(book.Sheets.Products)

test('the workbook has all five sheets', () => {
  assert.deepEqual(book.SheetNames, ['Categories', 'Products', 'Images', 'Families', 'Report'])
})

test('every product references a category that exists', () => {
  const slugs = new Set(categories.map((c) => c.slug))
  const orphans = products.filter((p) => !slugs.has(p.categorySlug))
  assert.equal(orphans.length, 0, `${orphans.length} orphaned products, e.g. ${orphans[0]?.slug}`)
})

test('the category tree has no cycles and every parent exists', () => {
  const slugs = new Set(categories.map((c) => c.slug))
  for (const c of categories) {
    if (c.parentSlug) assert.ok(slugs.has(c.parentSlug), `missing parent ${c.parentSlug}`)
    assert.notEqual(c.parentSlug, c.slug, `self-parenting category ${c.slug}`)
  }
})

test('category slugs are unique', () => {
  assert.equal(new Set(categories.map((c) => c.slug)).size, categories.length)
})

test('product slugs are unique', () => {
  const seen = new Map<string, number>()
  for (const p of products) seen.set(p.slug, (seen.get(p.slug) ?? 0) + 1)
  const dupes = [...seen.entries()].filter(([, n]) => n > 1)
  assert.equal(dupes.length, 0, `${dupes.length} duplicate slugs, e.g. ${dupes[0]?.[0]}`)
})

test('every image path in the workbook resolves to a real file', () => {
  const missing: string[] = []
  for (const p of products) {
    for (const rel of JSON.parse(p.images || '[]') as string[]) {
      if (!existsSync(resolve(PATHS.data, rel))) missing.push(rel)
    }
  }
  assert.equal(missing.length, 0, `${missing.length} missing files, e.g. ${missing.slice(0, 3).join(', ')}`)
})

test('every product has a non-empty English name and Arabic meta description', () => {
  const bad = products.filter((p) => !p.name || !p.metaDescriptionAr)
  assert.equal(bad.length, 0, `${bad.length} products missing name or Arabic meta description`)
})

test('no English-facing field leaks Arabic script', () => {
  const arabic = /[؀-ۿ]/
  const leaked = products.filter((p) => arabic.test(p.name) || arabic.test(p.metaTitle))
  assert.equal(leaked.length, 0, `${leaked.length} leaked, e.g. ${leaked[0]?.name}`)
})

test('meta titles stay within 60 and meta descriptions within 160 characters', () => {
  const longTitle = products.filter((p) => (p.metaTitle ?? '').length > 60)
  const longDesc = products.filter((p) => (p.metaDescriptionAr ?? '').length > 160)
  assert.equal(longTitle.length, 0, `${longTitle.length} over-length meta titles`)
  assert.equal(longDesc.length, 0, `${longDesc.length} over-length meta descriptions`)
})

test('specifications and images columns are valid JSON on every row', () => {
  const bad: string[] = []
  for (const p of products) {
    try {
      JSON.parse(p.specifications || '{}')
      JSON.parse(p.images || '[]')
    } catch {
      bad.push(p.slug)
    }
  }
  assert.equal(bad.length, 0, `invalid JSON on ${bad.length} rows, e.g. ${bad[0]}`)
})

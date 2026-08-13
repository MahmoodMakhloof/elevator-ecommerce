import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { curateBrands, EXCLUSIONS, originalLogoUrl, parseManufacturerPage, resolveBrandName } from '../brands'

const html = readFileSync(resolve(__dirname, '../__fixtures__/manufacturers.html'), 'utf8')

test('parseManufacturerPage extracts every manufacturer card', () => {
  assert.equal(parseManufacturerPage(html).length, 35)
})

test('parseManufacturerPage reads the display name and logo of a card', () => {
  const aldar = parseManufacturerPage(html).find((b) => b.nameRaw === 'ALDAR Factory')
  assert.ok(aldar)
  assert.equal(aldar.logoUrl, 'https://egylifts.com/image/cache/catalog/Manufacturers/aldar-100x100.jpg')
})

test('parseManufacturerPage keeps Arabic trade names in Arabic', () => {
  const names = parseManufacturerPage(html).map((b) => b.nameRaw)
  assert.ok(names.includes('الغانم للمصاعد'))
  assert.ok(names.includes('الجمل لمهمات المصاعد'))
})

test('parseManufacturerPage throws when the markup yields no cards', () => {
  assert.throws(() => parseManufacturerPage('<html><body>nothing here</body></html>'), /no manufacturer cards/i)
})

test('originalLogoUrl drops the cache segment and the size suffix', () => {
  assert.equal(
    originalLogoUrl('https://egylifts.com/image/cache/catalog/Manufacturers/aldar-100x100.jpg'),
    'https://egylifts.com/image/catalog/Manufacturers/aldar.jpg',
  )
})

test('originalLogoUrl handles the w and h size-suffix variants', () => {
  assert.equal(
    originalLogoUrl('https://egylifts.com/image/cache/catalog/Manufacturers/Logo1-100x100w.jpeg'),
    'https://egylifts.com/image/catalog/Manufacturers/Logo1.jpeg',
  )
  assert.equal(
    originalLogoUrl('https://egylifts.com/image/cache/catalog/Manufacturers/logo-100x100h.jpeg'),
    'https://egylifts.com/image/catalog/Manufacturers/logo.jpeg',
  )
})

test('originalLogoUrl leaves an already-original url alone', () => {
  const url = 'https://egylifts.com/image/catalog/Manufacturers/aldar.jpg'
  assert.equal(originalLogoUrl(url), url)
})

test('resolveBrandName passes a Latin name through verbatim', () => {
  assert.deepEqual(resolveBrandName('Mega-Electric'), { name: 'Mega-Electric', nameAr: null })
})

test('resolveBrandName keeps the Arabic original alongside the English rendering', () => {
  assert.deepEqual(resolveBrandName('الغانم للمصاعد'), {
    name: 'El Ghanem Elevators',
    nameAr: 'الغانم للمصاعد',
  })
})

// These five are the load-bearing assertion of the whole feature: the backfill joins
// items.brand to brands.name by equality, and these are the exact strings the catalog
// seeder already wrote into production.
test('resolveBrandName reproduces the exact brand strings that are in production', () => {
  const expected: Record<string, string> = {
    'الجمل لمهمات المصاعد': 'El Gamal Elevator Supplies',
    'الغانم للمصاعد': 'El Ghanem Elevators',
    'المصرية الأوروبية': 'Egyptian European',
    'الهندسية لتصنيع قطع غيار المصاعد': 'El Handasia Elevator Spare Parts',
    'سيجما لأنظمة المصاعد': 'Sigma Elevator Systems',
  }
  for (const [ar, en] of Object.entries(expected)) {
    assert.equal(resolveBrandName(ar).name, en, `${ar} should render as ${en}`)
  }
})

test('resolveBrandName uses a curated override where the lexicon is wrong', () => {
  // toEnglish drops most of this name and collides with a different real brand.
  assert.equal(resolveBrandName('الصفا الهندسية لماكينات اللحام').name, 'El Safa Engineering for Welding Machines')
})

test('resolveBrandName uses a curated override where the lexicon renders nothing', () => {
  assert.equal(resolveBrandName('النور لتصنيع الكبائن').name, 'El Nour Cabin Manufacturing')
})

test('resolveBrandName refuses to romanise an unknown Arabic name', () => {
  assert.throws(() => resolveBrandName('ورشة زقزوق للمصاعد'), /no english rendering/i)
})

test('curateBrands drops the four non-manufacturer rows', () => {
  const curated = curateBrands(parseManufacturerPage(html))
  assert.equal(curated.length, 31)
  const names = curated.map((b) => b.name)
  for (const excluded of Object.keys(EXCLUSIONS)) {
    assert.ok(!names.includes(excluded), `${excluded} should have been excluded`)
  }
})

test('curateBrands slugifies the english name', () => {
  const curated = curateBrands(parseManufacturerPage(html))
  const gamal = curated.find((b) => b.name === 'El Gamal Elevator Supplies')
  assert.ok(gamal)
  assert.equal(gamal.slug, 'el-gamal-elevator-supplies')
  assert.equal(gamal.nameAr, 'الجمل لمهمات المصاعد')
})

test('curateBrands throws when an exclusion no longer matches anything', () => {
  const stale = parseManufacturerPage(html).filter((b) => b.nameRaw !== 'lifts,elevators,elevator,prices')
  assert.throws(() => curateBrands(stale), /lifts,elevators,elevator,prices/)
})

test('curateBrands throws on a slug collision', () => {
  const dup = [
    { nameRaw: 'Star Tek', logoUrl: 'https://egylifts.com/image/catalog/a.jpg' },
    { nameRaw: 'star tek', logoUrl: 'https://egylifts.com/image/catalog/b.jpg' },
  ]
  assert.throws(() => curateBrands(dup, { requireExclusions: false }), /slug collision/i)
})

import { parseArgs, assertEndState } from '../prisma/bootstrap-production'
import type { EndStateCounts } from '../prisma/bootstrap-production'

describe('parseArgs', () => {
  it('defaults everything off/absent when no flags are given', () => {
    const args = parseArgs([], {}, '/repo/backend/prisma')
    expect(args.yesWipeProduction).toBe(false)
    expect(args.nonInteractive).toBe(false)
    expect(args.imageBaseUrl).toBeUndefined()
    expect(args.workbook).toBe('/repo/catalog-data/excel/montra-catalog.xlsx')
  })

  it('detects --yes-wipe-production when present', () => {
    expect(parseArgs(['--yes-wipe-production'], {}, '/app/prisma').yesWipeProduction).toBe(true)
  })

  it('detects --non-interactive when present', () => {
    expect(parseArgs(['--non-interactive'], {}, '/app/prisma').nonInteractive).toBe(true)
  })

  it('leaves --non-interactive false when absent, even with other flags set', () => {
    const args = parseArgs(['--yes-wipe-production'], {}, '/app/prisma')
    expect(args.nonInteractive).toBe(false)
  })

  it('parses --image-base-url= including a value that itself contains an "="', () => {
    const args = parseArgs(['--image-base-url=https://cdn.example/x?sig=abc=='], {}, '/app/prisma')
    expect(args.imageBaseUrl).toBe('https://cdn.example/x?sig=abc==')
  })

  it('falls back to CATALOG_IMAGE_BASE_URL when the flag is absent', () => {
    const args = parseArgs([], { CATALOG_IMAGE_BASE_URL: 'https://cdn.example/base' }, '/app/prisma')
    expect(args.imageBaseUrl).toBe('https://cdn.example/base')
  })

  it('prefers the --image-base-url flag over the env var', () => {
    const args = parseArgs(
      ['--image-base-url=https://flag.example'],
      { CATALOG_IMAGE_BASE_URL: 'https://env.example' },
      '/app/prisma',
    )
    expect(args.imageBaseUrl).toBe('https://flag.example')
  })

  it('parses --workbook= with an "=" in the value', () => {
    const args = parseArgs(['--workbook=/data/catalog=v2.xlsx'], {}, '/app/prisma')
    expect(args.workbook).toBe('/data/catalog=v2.xlsx')
  })

  it('falls back to CATALOG_WORKBOOK when the flag is absent', () => {
    const args = parseArgs([], { CATALOG_WORKBOOK: '/data/catalog.xlsx' }, '/app/prisma')
    expect(args.workbook).toBe('/data/catalog.xlsx')
  })

  it('prefers the --workbook flag over the env var', () => {
    const args = parseArgs(['--workbook=/flag.xlsx'], { CATALOG_WORKBOOK: '/env.xlsx' }, '/app/prisma')
    expect(args.workbook).toBe('/flag.xlsx')
  })

  it('defaults the workbook relative to the script directory when nothing is set', () => {
    const args = parseArgs([], {}, '/repo/backend/prisma')
    expect(args.workbook).toBe('/repo/catalog-data/excel/montra-catalog.xlsx')
  })
})

describe('assertEndState', () => {
  const passing: EndStateCounts = {
    supplierListingCount: 0,
    traderProfileCount: 0,
    itemCount: 1401,
    expectedItemCount: 1401,
    categoryCount: 50,
    adminCountBefore: 2,
    adminCountAfter: 2,
  }

  it('passes when every invariant holds', () => {
    expect(() => assertEndState(passing)).not.toThrow()
  })

  it('fails when supplier listings were created', () => {
    expect(() => assertEndState({ ...passing, supplierListingCount: 1 })).toThrow(/0 supplier listings/)
  })

  it('fails when a trader profile survived', () => {
    expect(() => assertEndState({ ...passing, traderProfileCount: 1 })).toThrow(/0 trader profiles/)
  })

  it('fails when item count is zero', () => {
    expect(() => assertEndState({ ...passing, itemCount: 0, expectedItemCount: 0 })).toThrow(/item count > 0/)
  })

  it('fails when item count does not match the workbook product-row count', () => {
    expect(() => assertEndState({ ...passing, itemCount: 1400 })).toThrow(/expected 1401 items/)
  })

  it('fails when category count is zero', () => {
    expect(() => assertEndState({ ...passing, categoryCount: 0 })).toThrow(/category count > 0/)
  })

  it('fails when the admin count changed', () => {
    expect(() => assertEndState({ ...passing, adminCountAfter: 1 })).toThrow(/admin user count changed/)
  })

  it('reports every violation at once, not just the first', () => {
    try {
      assertEndState({ ...passing, supplierListingCount: 3, traderProfileCount: 2, categoryCount: 0 })
      throw new Error('expected assertEndState to throw')
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      expect(message).toMatch(/supplier listings/)
      expect(message).toMatch(/trader profiles/)
      expect(message).toMatch(/category count/)
    }
  })
})

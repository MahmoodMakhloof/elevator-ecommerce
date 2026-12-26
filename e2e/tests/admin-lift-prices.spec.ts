import { test, expect } from '@playwright/test'
import { ADMIN_URL } from '../playwright.config'

/** The owner's lift prices, with the API answered here: what he writes, what he is warned of, and what is sent. */
const admin = { id: 'admin-prices', name: 'مسؤول الاختبار', email: 'admin@example.test', role: 'ADMIN' }
const own = (base: number, best = false) => ({
  doors: best ? 'AUTOMATIC' : 'SEMI_AUTOMATIC',
  machine: best ? 'GEARLESS' : 'GEARED',
  prices: { '320': base - 30_000, '450': base, '630': base + 40_000, '1000': base + 150_000 },
  perFloor: 20_000,
  maintenance: { upTo5: 1_000, from6To10: 1_500, from11: 2_000 },
})
const list = {
  packages: { ECONOMY: own(300_000), STANDARD: own(400_000), PREMIUM: own(800_000, true) },
  automaticDoors: { cabin: 50_000, perStop: 10_000 },
  gearless: 60_000,
  maxFloors: { '320': 6, '450': 10, '630': 20, '1000': 20 },
  gearedMaxFloors: 15,
  spreadPercent: 10,
}

test('the owner sets every price from one real quotation, sees what a customer sees, and saves', async ({ page }) => {
  const first = '2026-10-01T10:00:00.000Z'
  let stored = { value: JSON.stringify({ version: 2, items: [] }), at: first }
  let sent: { key: string; value: string; expectedUpdatedAt?: string }[] | null = null
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1', '')
    if (path === '/auth/me') return route.fulfill({ json: admin })
    if (path === '/client/calculator/price-list') return route.fulfill({ json: { enabled: true, updatedAt: stored.at, ...list } })
    if (path === '/admin/settings/all')
      return route.fulfill({ json: { values: { elevator_calculator_rates: stored.value }, versions: { elevator_calculator_rates: stored.at } } })
    if (path === '/admin/settings' && request.method() === 'PATCH') {
      sent = request.postDataJSON()
      stored = { value: sent![0].value, at: new Date().toISOString() }
      return route.fulfill({ json: {} })
    }
    return route.fulfill({ json: path === '/notifications/unread-count' ? { count: 0 } : [] })
  })

  // The old address leads to the page of its own.
  await page.goto(`${ADMIN_URL}/dashboard/settings?tab=calculator`)
  await expect(page.getByRole('heading', { level: 1, name: 'أسعار المصاعد' })).toBeVisible()
  // A card of the version before arrives already as a list.
  const field = (name: string) => page.getByRole('textbox', { name, exact: true })
  await expect(field('متوسط، 6 أفراد')).toHaveValue('400,000')
  const seen = page.getByRole('row', { name: /^5 أدوار/ })
  await expect(seen).toContainText('400')

  // One real quotation, 10 % over the calculator: his package follows it, the others wait.
  await field('سعر العرض الحقيقي').fill('440000')
  await page.getByRole('button', { name: 'اضبط «متوسط» عليه' }).click()
  await expect(field('متوسط، 6 أفراد')).toHaveValue('440,000')
  await expect(field('متوسط، كل دور زيادة')).toHaveValue('22,000')
  await expect(field('اقتصادي، 6 أفراد')).toHaveValue('300,000')
  await expect(seen).toContainText('440')

  // A price a customer would find odd is marked and explained.
  await field('متوسط، 8 أفراد').fill('٣٠٠٠٠٠')
  await expect(field('متوسط، 8 أفراد')).toHaveValue('300,000')
  await expect(field('متوسط، 8 أفراد')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('متوسط: سعر 8 أفراد لا يزيد على سعر 6 أفراد.')).toBeVisible()

  // A proposed amount is taken by pressing it.
  await page.getByRole('button', { name: 'قارن بالمقترح' }).click()
  await page.getByRole('button', { name: /^متوسط، 8 أفراد: خذ المقترح/ }).click()
  await expect(field('متوسط، 8 أفراد')).not.toHaveAttribute('aria-invalid', 'true')

  await page.getByRole('button', { name: 'حفظ ونشر' }).click()
  await expect(page.getByText(/آخر مراجعة اليوم/)).toBeVisible()
  expect(sent![0]).toMatchObject({ key: 'elevator_calculator_rates', expectedUpdatedAt: first })
  const value = JSON.parse(sent![0].value)
  expect(value).toMatchObject({ version: 3, gearedMaxFloors: 15, automaticDoors: list.automaticDoors })
  expect(value.packages.STANDARD.prices['450']).toBe(440_000)
  expect(value.packages.ECONOMY).toEqual(list.packages.ECONOMY)
  // Nothing left to save, only to say they were read again.
  await expect(page.getByRole('button', { name: 'راجعتها، ما زالت صحيحة' })).toBeVisible()
})

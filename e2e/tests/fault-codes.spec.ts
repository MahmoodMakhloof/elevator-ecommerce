import { test, expect } from '@playwright/test'

/** The library starts with four cards (backend/fault-cards and the KAS poster), all by migration, so these run on a fresh database. */

test('a technician presses the lit bars and gets the code, then its page', async ({ page }) => {
  await page.goto('/fault-codes')
  const reader = page.locator('section', { has: page.locator('#fault-reader') })
  const bar = (name: string) => reader.getByRole('switch', { name: `الخط ${name}`, exact: true })

  await bar('العلوي').click()
  await expect(reader.getByText('غياب فازة')).toBeVisible()
  await bar('الأوسط').click()
  await expect(bar('الأوسط')).toHaveAttribute('aria-checked', 'true')
  await expect(reader.getByText('أمان الكالون: المصعد وقف على الأدوار ولم يفتح الكالون')).toBeVisible()

  await reader.getByRole('link', { name: 'التفاصيل والقطع' }).click()
  await expect(page).toHaveURL(/\/fault-codes\/kas\/2020\/16$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('كود العطل 16 في كارت كاس 2020 KAS')
  await expect(page.getByRole('img', { name: 'شكل الكود 16 على الشاشة' }).first()).toBeVisible()
  // Where to go: the part itself, marked on the lift, leading to its lesson.
  const place = page.getByRole('link', { name: /مكانه في المصعد/ })
  await expect(place).toContainText('الكالون')
  await expect(place).toHaveAttribute('href', /#faults$/)
  await page.getByRole('link', { name: /التالي 17/ }).click()
  await expect(page.getByText('أمان الشوكة: المصعد وقف على الأدوار ولم يفتح الباب').first()).toBeVisible()
})

test('a shape no code has offers the closest ones; the open door is the flashing floor number', async ({ page }) => {
  await page.goto('/fault-codes/kas/control-card')
  const reader = page.locator('section', { has: page.locator('#fault-reader') })
  for (const name of ['العلوي الأيمن', 'السفلي الأيمن', 'السفلي']) await reader.getByRole('switch', { name: `الخط ${name}`, exact: true }).click()
  await expect(reader.getByText('أقرب الأشكال', { exact: true })).toBeVisible()
  await reader.getByRole('button', { name: 'رقم الدور يظهر ويختفي' }).click()
  await expect(reader.getByText('الباب مفتوح')).toBeVisible()
})

test('the parts search answers a code too, and hands it to the library', async ({ page }) => {
  await page.goto(`/items?search=${encodeURIComponent('كود 16')}`)
  const hits = page.locator('section', { has: page.locator('#fault-hits') })
  await expect(hits.getByRole('link', { name: /مشكلة في أمان الكالون/ })).toBeVisible()
  await hits.getByRole('link', { name: 'الكل' }).click()
  await expect(page.getByRole('link', { name: /16 · كارت كاس 2020 KAS/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /0-31 · كارت فيجا/ })).toBeVisible()
})

test('codes are found by number and by words, in both languages', async ({ page }) => {
  await page.goto('/fault-codes')
  const list = page.locator('section', { has: page.locator('#fault-list') })
  await expect(list.getByRole('listitem')).toHaveCount(26)
  await list.getByRole('searchbox').fill('4')
  await expect(list.getByRole('listitem')).toHaveCount(1)
  await list.getByRole('searchbox').fill('كالون')
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await page.goto('/fault-codes?lang=en')
  await page.getByRole('switch', { name: 'Bottom bar', exact: true }).click()
  await expect(page.getByText('Door lock circuit error').first()).toBeVisible()
})

test('a card that writes its codes: a floor number, a screen text, its sheet, and the way to the guide and back', async ({ page }) => {
  test.setTimeout(150_000)
  await page.goto('/fault-codes/vega/veg2000')
  const list = page.locator('section', { has: page.locator('#fault-list') })
  await list.getByRole('searchbox').fill('5')
  await expect(list.getByRole('link', { name: /0-31/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: /^بطاقة كارت فيجا/ })).toBeVisible()

  await page.goto('/fault-codes/artronic/sahab/33')
  await expect(page.getByText('CAM TIMOUT ERR')).toBeVisible()
  await page.getByRole('link', { name: /مكانه في المصعد/ }).click()
  await expect(page).toHaveURL(/\/guides\/[^/]+#faults$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('الكامة')
  await expect(page.getByRole('tab', { name: 'الأعطال' })).toHaveAttribute('aria-selected', 'true')
  // Guide pages are built before the API is up: the codes come with the page's next refresh.
  const codes = page.locator('#guide-codes')
  await expect(async () => {
    await page.reload()
    await expect(codes).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 90_000, intervals: [2000, 5000, 10_000] })
  await codes.locator('summary').first().click()
  await codes.locator('summary', { hasText: 'سحاب' }).click()
  await codes.getByRole('link', { name: /^33/ }).click()
  await expect(page).toHaveURL(/\/fault-codes\/artronic\/sahab\/33$/)
})

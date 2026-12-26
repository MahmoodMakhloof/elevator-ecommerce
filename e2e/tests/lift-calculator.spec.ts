import { test, expect, type Page } from '@playwright/test'

/**
 * The lift price calculator, over the demo price list of the dev seed: 400,000 for the usual lift of a five-floor
 * building, 20,000 a floor, automatic doors 50,000 and 10,000 a stop, a gearless machine 60,000.
 */
const tool = (page: Page) => page.getByRole('region', { name: 'حاسبة سعر الأسانسير' })
const price = (page: Page) => tool(page).locator('[aria-live=polite]')
const floors = (page: Page) => page.getByRole('slider', { name: 'عدد الأدوار فوق الأرضي' })

/** The pages are built before the server is up, and take the prices the next time they are made (every five minutes). */
async function open(page: Page, path: string) {
  test.setTimeout(400_000)
  await expect(async () => {
    await page.goto(path)
    await expect(price(page)).toContainText('ج.م', { timeout: 3_000 })
  }).toPass({ timeout: 330_000, intervals: [2_000, 5_000, 15_000] })
}

test('a visitor builds his lift by hand and the price follows', async ({ page }) => {
  await open(page, '/elevator-price-calculator')
  await expect(price(page)).toContainText('400,000')
  await expect(price(page)).toContainText('440,000')

  // The roof is pulled up: more floors, 20,000 each.
  const roof = floors(page)
  await roof.scrollIntoViewIfNeeded()
  const box = (await roof.boundingBox())!
  await page.mouse.move(box.x + 20, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(box.x + 20, box.y - 60, { steps: 12 })
  await page.mouse.up()
  const now = Number(await roof.getAttribute('aria-valuenow'))
  expect(now).toBeGreaterThan(5)
  await expect(price(page)).toContainText((400_000 + (now - 5) * 20_000).toLocaleString('en-US'))
  await roof.press('Home')
  await expect(roof).toHaveAttribute('aria-valuetext', 'دورين، 3 وقفات بالأرضي')
  await tool(page).getByRole('button', { name: 'دور زيادة' }).click()
  await expect(price(page)).toContainText('360,000')

  // His doors and machine: a cabin door and four landings', then the machine.
  await tool(page).getByRole('button', { name: 'الأبواب: نصف أوتوماتيك. غيّر' }).click()
  await expect(price(page)).toContainText('450,000')
  await tool(page).getByRole('button', { name: /جيرلس.*يزيد 60,000/ }).click()
  await expect(price(page)).toContainText('510,000')

  // Six flats share it.
  await expect(tool(page).getByText('نصيب الشقة من 6 شقق')).toContainText('85,000')

  // Four persons do for a low building; for a tall one the calculator takes the next cabin and says so.
  await tool(page).getByRole('button', { name: /^4 أفراد/ }).click()
  await roof.press('PageUp')
  await expect(tool(page).getByText('كابينة 4 أفراد تكفي حتى 6 أدوار، فاخترنا الأكبر منها.')).toBeVisible()

  // The request to companies carries it all.
  const request = tool(page).getByRole('link', { name: 'اطلب عروض شركات التركيب' })
  await expect(request).toHaveAttribute('href', /floors=8&buildingType=RESIDENTIAL&capacityKg=450&doorType=AUTOMATIC&machineType=GEARLESS&tier=STANDARD/)
})

test('a price in the table opens that lift in the calculator, here or from a link', async ({ page }) => {
  await open(page, '/elevator-price-calculator')
  await page.getByRole('link', { name: /^8 أدوار، 8 أفراد، متوسط: من 500,000/ }).click()
  await expect(floors(page)).toHaveAttribute('aria-valuenow', '8')
  await expect(price(page)).toContainText('500,000')
  await expect(floors(page)).toBeInViewport()

  await page.goto('about:blank')
  await page.goto('/elevator-price-calculator#floors=3&cabin=320&package=PREMIUM&building=VILLA')
  await expect(floors(page)).toHaveAttribute('aria-valuenow', '3')
  await expect(tool(page).getByRole('radio', { name: 'فيلا' })).toHaveAttribute('aria-checked', 'true')
  await expect(price(page)).toContainText('730,000')
})

test('a tower is left to a quotation, and maintenance is priced by the month', async ({ page }) => {
  await open(page, '/elevator-price-calculator')
  await floors(page).press('End')
  await expect(price(page)).toContainText('يحتاج إلى عرض سعر')

  test.setTimeout(400_000)
  const monthly = page.getByRole('region', { name: 'حاسبة تكلفة الصيانة الشهرية' })
  await expect(async () => {
    await page.goto('/elevator-price/maintenance-monthly-cost')
    await expect(monthly.locator('[aria-live=polite]')).toContainText('1,500', { timeout: 3_000 })
  }).toPass({ timeout: 330_000, intervals: [2_000, 5_000, 15_000] })
  await monthly.getByRole('button', { name: 'دور أقل' }).click()
  await expect(monthly.locator('[aria-live=polite]')).toContainText('1,000')
  await expect(monthly.locator('[aria-live=polite]')).toContainText('في السنة من 12,000')
})

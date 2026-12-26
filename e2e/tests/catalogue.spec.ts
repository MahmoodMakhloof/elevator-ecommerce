import { test, expect } from '@playwright/test'
import { MOVED_CATEGORIES } from '../../frontend-client/content/categories/moved'
import { WANTS } from '../../frontend-client/content/guides/buy'
import { lessonOf } from '../../frontend-client/content/guides/lessons'
import { SYMPTOM_TREES } from '../../frontend-client/content/guides/trees'
import { API_URL } from '../playwright.config'

/**
 * The catalogue the way a lift is, and the parts a fault asks for. The dev seed has its own few shelves, so these hold with
 * any catalogue: a part the store has is a product, one it has not is a request to the traders.
 */
const guide = (slug: string) => `/guides/${encodeURIComponent(slug)}`

test('a place shows its parts by picture, and a part shows its lesson', async ({ page }) => {
  await page.goto('/categories')
  await expect(page.locator('h1')).toHaveText('أقسام قطع غيار المصاعد')
  // Not the list by size and maker under the pictures, which names every shelf again.
  const tile = page.locator('section:not([aria-labelledby="by-choice"]) a[href="/categories/automatic-doors"]').last()
  await expect(tile.locator('..').locator('..').locator('a[href="/categories/semi-automatic-doors"]')).toBeVisible()
  await tile.click()
  await expect(page).toHaveURL(/\/categories\/automatic-doors$/)
  await page.getByRole('link', { name: /افهم القطعة على مجسم 3D/ }).click()
  await expect(page).toHaveURL(new RegExp(guide('أبواب-المصعد')))
})

test('a shelf is divided the way it is asked for, and each part of it leads both ways', async ({ page }) => {
  await page.goto('/categories/automatic-doors')
  await page.getByRole('navigation', { name: 'اختر من القسم' }).locator('a[href="/categories/automatic-doors/cabin"]').click()
  await expect(page).toHaveURL(/\/categories\/automatic-doors\/cabin$/)
  await expect(page.locator('h1')).toHaveText('باب أسانسير داخلي أوتوماتيك')
  // Every model stands in the comparison, each a link to its page; the page leads back to all like it.
  const first = page.getByRole('region', { name: /^قارن/ }).getByRole('link').first()
  const name = (await first.innerText()).trim()
  await first.click()
  await expect(page).toHaveURL(/\/items\//)
  await expect(page.locator('h1')).toHaveText(name)
  await page.getByRole('navigation', { name: 'تصفح ما يشبهها' }).getByRole('link', { name: /باب أسانسير داخلي أوتوماتيك/ }).click()
  await expect(page).toHaveURL(/\/categories\/automatic-doors\/cabin$/)
})

test('a shelf names every product it holds, and an unknown choice leads to the shelf', async ({ page, request }) => {
  const shelf = await (await request.get(`${API_URL}/client/items/shelves/automatic-doors`)).json()
  await page.goto('/categories/automatic-doors/nothing-like-it')
  await expect(page).toHaveURL(/\/categories\/automatic-doors$/)
  const links = page.getByRole('region', { name: /^كل موديلات/ }).locator('a[href^="/items/"]')
  await expect(links).toHaveCount(shelf.total)
})

test('every address the catalogue had before leads to where its goods are now', async ({ request }) => {
  for (const [from, to] of Object.entries(MOVED_CATEGORIES)) {
    const answer = await request.get(`/categories/${from}`, { maxRedirects: 0 })
    expect([from, answer.status(), answer.headers().location]).toEqual([from, 308, `/categories/${to}`])
  }
})

test('a fault offers the parts that mend it, each a product or a request', async ({ page }) => {
  await page.goto(`${guide('الكونتاكتور')}#faults`)
  const fault = lessonOf('الكونتاكتور')!.faults.find((f) => f.buy?.length)!
  await page.getByRole('button', { name: fault.seeAr }).click()
  const parts = page.locator('#panel-faults').getByRole('region', { name: 'القطع المناسبة' })
  await expect(parts).toHaveCount(1)
  const first = parts.getByRole('link').first()
  await expect(first).toHaveAttribute('href', /^\/(items\/|market\?from=fault)/)
  if ((await first.getAttribute('href'))!.startsWith('/market')) await expect(first).toContainText(WANTS[fault.buy![0]].nameAr)
})

test('a complaint ends at its parts', async ({ page }) => {
  const slug = 'المصعد-لا-يتحرك'
  const tree = SYMPTOM_TREES[slug]
  await page.goto(guide(slug))
  const card = page.getByRole('region', { name: 'التشخيص خطوة بخطوة' })
  // «لا» until a cause that names its parts.
  let at = tree.steps.find((s) => s.id === tree.start)
  while (at) {
    await expect(card.getByText(at.askAr)).toBeVisible()
    const no = at.no
    const end = tree.ends.find((e) => e.id === no)
    await card.getByRole('button', { name: end && !end.buy?.length ? 'نعم' : 'لا', exact: true }).click()
    const next = end && !end.buy?.length ? at.yes : no
    if (tree.ends.some((e) => e.id === next)) break
    at = tree.steps.find((s) => s.id === next)
  }
  await expect(card.getByRole('region', { name: 'القطع المناسبة' }).getByRole('link').first()).toBeVisible()
})

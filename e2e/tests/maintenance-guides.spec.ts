import { test, expect } from '@playwright/test'
import { ALL_GUIDES } from '../../frontend-client/content/guides'
import {
  hasGenericOwnerAction,
  quickOf,
} from '../../frontend-client/content/guides/quick'

test('every guide URL render reviewed content and article metadata', async ({
  request,
}) => {
  for (const guide of ALL_GUIDES) {
    const response = await request.get(
      `/guides/${encodeURIComponent(guide.slug)}`,
    )
    expect(response.status(), guide.slug).toBe(200)
    const html = await response.text()
    expect(html).toContain(guide.titleAr)
    expect(html).toContain(guide.correctionAr)
    const quick = quickOf(guide.slug)
    expect(quick, `${guide.slug} has a quick layer`).toBeTruthy()
    expect(html).toContain('الدليل السريع')
    expect(html).toContain('متى تتوقف عن الاستخدام؟')
    if (quick) expect(html).toContain(quick.oneLineAr.slice(0, 20))
    if (!hasGenericOwnerAction(guide.ownerActions)) {
      expect(html).toContain('للعميل والمالك: ماذا تفعل؟')
    }
    expect(html).toContain('TechArticle')
    expect(html).not.toContain('"@type":"HowTo"')
  }
  expect((await request.get('/guides/not-a-real-guide')).status()).toBe(404)
})

test('Arabic search, filters, empty state and article checklist work', async ({
  page,
}) => {
  await page.goto('/guides')
  const library = page.locator('#guide-library')
  await library.getByLabel('ابحث في أدلة الصيانة').fill('الاوفرلود')
  await expect(
    library.getByRole('heading', { name: 'الأوفرلود', exact: true }),
  ).toBeVisible()
  await library.getByLabel('ابحث في أدلة الصيانة').fill('zzzz-no-match')
  await expect(library.getByText('لم نجد دليلاً بهذا الوصف')).toBeVisible()
  await library.getByRole('button', { name: 'إظهار كل الأدلة' }).click()
  await library
    .getByRole('button', { name: /^الكهرباء والتحكم/ })
    .click()
  await expect(library.locator('h4')).toHaveCount(13)
  await library.getByLabel('ابحث في أدلة الصيانة').fill('الاوفرلود')
  await library.getByRole('link').click()
  await expect(page.locator('h1')).toContainText('الأوفرلود')
  await page.getByRole('checkbox').first().check()
  await expect(page.getByText('1 من 5 بنود تمت مراجعتها')).toBeVisible()
  await expect(page.locator('#guide-sources a')).toHaveCount(2)
})

test('the visit checklist is ticked place by place', async ({ page }) => {
  await page.goto('/guides')
  await page.getByRole('link', { name: /^فحوص زيارة الصيانة/ }).first().click()
  const visit = page.locator('#visit')
  await visit.getByRole('checkbox').first().check()
  await expect(visit.getByText('1 من 3')).toBeVisible()
})

test('each guide shows a location diagram for its own zone', async ({
  page,
}) => {
  const cases: [string, string][] = [
    ['أقفال-الأبواب', 'باب الدور'],
    ['محرك-المصعد', 'حيّز الماكينة'],
    ['كارتة-التشغيل', 'لوحة التحكم'],
    ['حساسات-المصعد', 'البئر ومسار الحركة'],
    ['لوحة-الطلبات', 'الكابينة'],
    ['المصعد-لا-يتحرك', 'المنظومة كاملة'],
  ]
  for (const [slug, label] of cases) {
    await page.goto(`/guides/${encodeURIComponent(slug)}`)
    const figure = page.locator('header figure').first()
    // Unlike the old shared photo, the diagram is informative, so it stays on mobile.
    await expect(figure.locator('svg'), slug).toBeVisible()
    await expect(figure, slug).toContainText(`موضع الجزء: ${label}`)
    await expect(figure.locator('svg'), slug).toHaveAttribute(
      'aria-label',
      new RegExp(label),
    )
  }
})

test('3D model loads on request, responds to selection and keeps text available', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/guides')
  const explorer = page.locator('#explore-elevator')
  await expect(explorer.locator('canvas')).toHaveCount(0)
  await explorer
    .getByRole('button', { name: 'تشغيل نموذج المصعد ثلاثي الأبعاد' })
    .click()
  await expect(explorer.locator('canvas')).toBeVisible()
  await explorer.getByRole('button', { name: 'الأبواب والأقفال' }).click()
  await expect(
    explorer.getByRole('heading', { name: 'الأبواب والأقفال' }),
  ).toBeVisible()
  await expect(
    explorer.getByText('إغلاق الباب ظاهرياً لا يثبت تعشيق القفل.'),
  ).toBeVisible()
  await explorer.getByRole('button', { name: 'إعادة العرض' }).click()
  await expect(explorer.locator('canvas')).toBeVisible()
  expect(errors).toEqual([])
})

test('mobile layout and no-WebGL fallback remain usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      type: string,
      ...args: unknown[]
    ) {
      if (type.startsWith('webgl')) return null
      return getContext.apply(this, [type, ...args] as Parameters<
        typeof getContext
      >)
    } as typeof getContext
  })
  await page.goto('/guides')
  await expect(page.locator('h1')).toContainText('المصاعد')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  const explorer = page.locator('#explore-elevator')
  await explorer
    .getByRole('button', { name: 'تشغيل نموذج المصعد ثلاثي الأبعاد' })
    .click()
  await expect(
    explorer.getByText('صورة توضيحية · شرح الأجزاء متاح بجانبها'),
  ).toBeVisible()
  await explorer.getByRole('button', { name: 'الأبواب والأقفال' }).click()
  await explorer.getByRole('link', { name: 'افتح الدليل المرتبط' }).click()
  await expect(page.locator('h1')).toContainText('أقفال الأبواب')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  await page
    .getByRole('link', { name: 'المراجع وحدود التطبيق', exact: true })
    .click()
  await expect(page.locator('#guide-sources')).toBeInViewport()
})

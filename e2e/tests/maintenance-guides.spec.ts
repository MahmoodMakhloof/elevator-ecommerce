import { test, expect, type Page } from '@playwright/test'
import { ALL_GUIDES } from '../../frontend-client/content/guides'
import { SAFETY_CHAIN } from '../../frontend-client/content/guides/chain'
import { GUIDE_ENTRAPMENT_SLUG, HOME_PARTS, TRAPPED_NOW } from '../../frontend-client/content/guides/hub'
import { lessonOf } from '../../frontend-client/content/guides/lessons'
import { GUIDE_PLACES } from '../../frontend-client/content/guides/places'
import { VISIT_CHECKLIST } from '../../frontend-client/content/guides/tech'
import { SYMPTOM_TREES } from '../../frontend-client/content/guides/trees'

const guide = (slug: string) => `/guides/${encodeURIComponent(slug)}`
/** Text as React writes it into HTML. */
const inHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Without WebGL the guide keeps to its pictures: every test that is not about the 3D runs that way, fast and the same everywhere. */
async function noWebGL(page: Page) {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if (type.startsWith('webgl')) return null
      return getContext.apply(this, [type, ...args] as Parameters<typeof getContext>)
    } as typeof getContext
  })
}

test('every guide is whole in its HTML: the lesson, its questions and its sources', async ({ request }) => {
  for (const g of ALL_GUIDES) {
    const response = await request.get(guide(g.slug))
    expect(response.status(), g.slug).toBe(200)
    const html = await response.text()
    expect(html, g.slug).toContain(inHtml(g.titleAr))
    expect(html, g.slug).toContain(inHtml(g.faq[0].q))
    expect(html, g.slug).toContain(inHtml(g.sources[0].title))
    expect(html, g.slug).toContain('TechArticle')
    expect(html, g.slug).not.toContain('"@type":"HowTo"')
    const lesson = lessonOf(g.slug)
    if (lesson) {
      expect(html, g.slug).toContain(inHtml(lesson.ideaAr))
      for (const f of lesson.faults) expect(html, g.slug).toContain(inHtml(f.whyAr))
      expect(html, g.slug).toContain(inHtml(lesson.quiz[0].askAr))
    }
    const tree = SYMPTOM_TREES[g.slug]
    if (tree) for (const s of tree.steps) expect(html, g.slug).toContain(inHtml(s.askAr))
  }
  expect((await request.get('/guides/not-a-real-guide')).status()).toBe(404)
})

test('one search finds a part, a complaint and a code', async ({ page }) => {
  await noWebGL(page)
  await page.goto('/guides')
  const search = page.getByLabel('ابحث في دليل الصيانة')
  const finder = page.getByRole('search').filter({ has: search })
  await search.fill('الاوفرلود')
  await expect(finder.getByRole('link', { name: /^الأوفرلود/ })).toBeVisible()
  await search.fill('كلام غير موجود')
  await expect(finder.getByText('لا توجد نتيجة')).toBeVisible()
  await search.fill('E12')
  await expect(finder.getByRole('link', { name: /E12/ })).toHaveAttribute('href', '/fault-codes?q=E12')
  await search.fill('فرامل')
  await finder.getByRole('link', { name: /^الفرامل/ }).click()
  await expect(page.locator('h1')).toContainText('فرامل')
})

test('the lift leads to a place, its parts, and a part', async ({ page }) => {
  await noWebGL(page)
  await page.goto('/guides')
  const lift = page.locator('#lift')
  const panel = GUIDE_PLACES.find((p) => p.key === 'panel')!
  await lift.getByRole('group', { name: 'أماكن المصعد' }).getByRole('button', { name: panel.nameAr }).click()
  await expect(lift.getByRole('heading', { level: 3 })).toHaveCount(1)
  await expect(lift.locator('section:visible li')).toHaveCount(panel.parts.length)
  // Its number on the picture names the piece and offers its lesson.
  await lift.getByRole('button', { name: /^1\. / }).click()
  await expect(lift.getByRole('link', { name: 'افتح' })).toBeVisible()
  await lift.locator('section:visible').getByRole('link', { name: 'الكونتاكتور' }).click()
  await expect(page.locator('h1')).toContainText('الكونتاكتور')
  await page.getByRole('navigation', { name: 'مسار التنقل' }).getByRole('link', { name: panel.nameAr }).click()
  await expect(page.locator('#lift').getByRole('heading', { level: 3 })).toHaveCount(1)
})

test('the home page leads to a complaint and to a part', async ({ page }) => {
  await noWebGL(page)
  await page.goto('/')
  const block = page.locator('#guide')
  // The panel's guide answers a complaint too, so a part's link is the one that carries its picture.
  for (const slug of HOME_PARTS) await expect(block.locator(`a[href="${guide(slug)}"]`).filter({ has: page.locator('img') })).toHaveCount(1)
  await block.getByRole('link', { name: 'المصعد لا يتحرك' }).click()
  await expect(page).toHaveURL(new RegExp(`${guide('المصعد-لا-يتحرك')}$`))
})

test('a lesson: the pieces, a fault with its reasons, the checks and the questions', async ({ page }) => {
  await noWebGL(page)
  const lesson = lessonOf('الكونتاكتور')!
  await page.goto(guide('الكونتاكتور'))
  const tab = (name: string) => page.getByRole('tab', { name })
  await expect(tab('كيف يعمل')).toHaveAttribute('aria-selected', 'true')
  await tab('الأجزاء').click()
  await page.locator('#panel-parts').getByRole('button').first().click()
  await expect(page.locator('#panel-parts').getByText(lesson.model.items[0].nameEn)).toBeVisible()
  await tab('الأعطال').click()
  await page.getByRole('button', { name: lesson.faults[0].seeAr }).click()
  await expect(page.getByText(lesson.faults[0].whyAr)).toBeVisible()
  await expect(page).toHaveURL(/#faults$/)
  await tab('الفحص').click()
  await page.getByRole('checkbox').first().click()
  await expect(page.locator('#panel-check').getByText(/^1 من /)).toBeVisible()
  await tab('اختبر نفسك').click()
  const q = lesson.quiz[0]
  await page.getByRole('group', { name: q.askAr }).getByRole('button', { name: q.options[q.answer], exact: true }).click()
  await expect(page.getByText(q.whyAr)).toBeVisible()
})

test('a complaint reaches its cause by yes and no, and the way back is open', async ({ page }) => {
  await noWebGL(page)
  const tree = SYMPTOM_TREES['المصعد-لا-يتحرك']
  await page.goto(guide('المصعد-لا-يتحرك'))
  const first = tree.steps.find((s) => s.id === tree.start)!
  const second = tree.steps.find((s) => s.id === first.no)!
  const card = page.getByRole('region', { name: 'التشخيص خطوة بخطوة' })
  await expect(card.getByText(first.askAr)).toBeVisible()
  await card.getByRole('button', { name: 'لا', exact: true }).click()
  await expect(card.getByText(second.askAr)).toBeVisible()
  await card.getByRole('button', { name: 'السؤال السابق' }).click()
  await expect(card.getByText(first.askAr)).toBeVisible()
  await card.getByRole('button', { name: 'نعم', exact: true }).click()
  const end = tree.ends.find((e) => e.id === first.yes)!
  await expect(card.getByText(end.titleAr)).toBeVisible()
  // The cause is known, so its guide opens on the part's faults.
  await expect(card.getByRole('link', { name: /^افتح دليل/ })).toHaveAttribute('href', `${guide(end.slug!)}#faults`)
})

test('whoever rides or owns the lift reads their part first on a complaint', async ({ page }) => {
  await noWebGL(page)
  await page.goto(guide(GUIDE_ENTRAPMENT_SLUG))
  // A trapped rider: before the model and before any question.
  const now = page.getByRole('region', { name: TRAPPED_NOW.titleAr })
  await expect(now.getByRole('listitem')).toHaveCount(TRAPPED_NOW.stepsAr.length)
  const card = page.getByRole('region', { name: 'التشخيص خطوة بخطوة' })
  expect((await now.boundingBox())!.y).toBeLessThan((await card.boundingBox())!.y)
  const owner = page.locator('#for-owner')
  await expect(owner).toHaveAttribute('open', '')
  // On a part's page it is folded: that page is for the technician.
  await page.goto(guide('الكونتاكتور'))
  await expect(owner).not.toHaveAttribute('open', '')
})

test('the safety chain drill is solved by measuring', async ({ page }) => {
  await noWebGL(page)
  await page.goto(`${guide('دائرة-الأمان')}#drill`)
  const drill = page.locator('#panel-drill')
  // The first fault is the same for everyone (ChainDrill.tsx): the voltage passes the point before it and stops at it.
  const [before, open] = [SAFETY_CHAIN[4], SAFETY_CHAIN[5]]
  await drill.getByRole('button', { name: `قِس بعد ${before.nameAr}` }).click()
  await expect(drill.getByText('110 V')).toBeVisible()
  await drill.getByRole('button', { name: `${before.nameAr} هي المفتوحة` }).click()
  await expect(drill.getByText('الجهد يصل بعدها، فهي موصلة.')).toBeVisible()
  await drill.getByRole('button', { name: `قِس بعد ${open.nameAr}` }).click()
  await expect(drill.getByText('0 V', { exact: true })).toBeVisible()
  await drill.getByRole('button', { name: `${open.nameAr} هي المفتوحة` }).click()
  await expect(drill.getByText('وجدتها بعد 2 قياسات')).toBeVisible()
})

test('the visit list is ticked place by place', async ({ page }) => {
  await noWebGL(page)
  await page.goto(guide('فحوص-زيارة-الصيانة'))
  const total = VISIT_CHECKLIST.reduce((n, g) => n + g.items.length, 0)
  await page.getByRole('checkbox', { name: VISIT_CHECKLIST[0].items[0] }).check()
  await expect(page.getByText(`1 من ${total} بندًا`)).toBeVisible()
  await page.getByRole('button', { name: `التالي: ${VISIT_CHECKLIST[1].titleAr}` }).click()
  await expect(page.getByRole('checkbox', { name: VISIT_CHECKLIST[1].items[0] })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: VISIT_CHECKLIST[0].items[0] })).toBeHidden()
})

test('the index is one tap away from any guide', async ({ page }) => {
  await noWebGL(page)
  await page.goto(guide('الريلاي'))
  await page.getByRole('button', { name: 'الفهرس' }).click()
  const index = page.getByRole('dialog', { name: 'فهرس الدليل' })
  await expect(index.getByRole('link', { name: 'الريلاي' })).toHaveAttribute('aria-current', 'page')
  await index.getByRole('link', { name: 'المحرك', exact: true }).click()
  await expect(page.locator('h1')).toContainText('محرك')
  await expect(index).toBeHidden()
})

test('the 3D model comes in by itself and follows the page', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(guide('فرامل-المصعد'))
  const stage = page.locator('[data-stage=brake]')
  // «off» where the browser has no WebGL at all: the picture stays and the page works the same.
  await expect(stage).toHaveAttribute('data-phase', /ready|off/, { timeout: 30_000 })
  await page.getByRole('tab', { name: 'الأجزاء' }).click()
  await page.locator('#panel-parts').getByRole('button').first().click()
  await expect(stage.getByRole('button', { name: /^1\. / })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('tab', { name: 'كيف يعمل' }).click()
  await stage.getByRole('button', { name: 'فكّك' }).or(stage.getByRole('button', { name: 'تفكيك' })).first().click()
  await expect(stage.getByRole('button', { name: 'تجميع' })).toBeVisible()
  expect(errors).toEqual([])
})

test('the model stands on its own for the apps, with no site round it', async ({ page }) => {
  await noWebGL(page)
  await page.goto('/guides/3d/contactor')
  await expect(page.locator('[data-stage=contactor]')).toBeVisible()
  await expect(page.locator('header, footer')).toHaveCount(0)
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/)
  expect((await page.goto('/guides/3d/not-a-model'))!.status()).toBe(404)
})

test('nothing is wider than a phone', async ({ page }) => {
  await noWebGL(page)
  await page.setViewportSize({ width: 360, height: 740 })
  for (const path of ['/guides', guide('الكونتاكتور'), guide('المصعد-لا-يتحرك'), guide('دائرة-الأمان'), guide('فحوص-زيارة-الصيانة'), guide('اشتراطات-الصيانة')]) {
    await page.goto(path)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true)
  }
})

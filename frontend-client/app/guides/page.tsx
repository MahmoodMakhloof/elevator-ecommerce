import type { Metadata } from 'next'
import Link from 'next/link'
import { Boxes, ChevronLeft, ClipboardCheck, Cpu, ShieldCheck, Stethoscope, TriangleAlert, type LucideIcon } from 'lucide-react'
import { ALL_GUIDES } from '@/content/guides'
import { GUIDE_SYMPTOMS, OWNER_SLUGS, TRAPPED_NOW } from '@/content/guides/hub'
import { ELEVATOR_MODEL } from '@/content/guides/lessons/elevator'
import { SAFETY_GUIDE_SLUG, VISIT_GUIDE_SLUG } from '@/content/guides/tech'
import { GUIDE_VIEWS } from '@/content/guides/views'
import { GuideFinder } from '@/components/guides/lift/GuideFinder'
import { LiftMap } from '@/components/guides/lift/LiftMap'
import { HYDRAULIC_SLUG, finderEntries, guideHref, partCard, partPicture, placeCards, shortName } from '@/components/guides/guide-data'
import { quickOf } from '@/content/guides/quick'
import { serializeJsonLd } from '@/lib/seo/json-ld'
import { SITE_URL } from '@/lib/seo/site'

const TITLE = 'دليل صيانة المصاعد: كيف يعمل كل جزء ولماذا يتعطل | مونترا'
const DESCRIPTION = 'مصعد كامل ثلاثي الأبعاد تشغّله وتفكّه: الفرامل والكونتاكتور والكالون والانفرتر وكل جزء، كيف يعمل، وأسباب أعطاله، وترتيب فحصه للفني.'

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/guides` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/guides`, type: 'website', locale: 'ar_EG', siteName: 'Montra', images: [{ url: '/images/guides/og/guides.jpg', width: 1200, height: 630, alt: 'دليل صيانة المصاعد من مونترا' }] },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: ['/images/guides/og/guides.jpg'] },
}

const STARTS: { icon: LucideIcon; title: string; text: string; href: string }[] = [
  { icon: Stethoscope, title: 'عندي عطل', text: 'أسئلة قصيرة توصلك للسبب', href: '#faults' },
  { icon: Cpu, title: 'عندي كود', text: 'معناه ومن أين تبدأ', href: '/fault-codes' },
  { icon: Boxes, title: 'أبحث عن جزء', text: 'شغّله وفكّه وافهمه', href: '#lift' },
]

const TOOLS: { icon: LucideIcon; title: string; text: string; href: string }[] = [
  { icon: ShieldCheck, title: 'دائرة الأمان', text: 'افهمها على المصعد، ثم تدرب على إيجاد النقطة المفتوحة.', href: guideHref(SAFETY_GUIDE_SLUG) },
  { icon: ClipboardCheck, title: 'زيارة الصيانة', text: 'قائمة فحص تمشي معك من مكان إلى مكان.', href: guideHref(VISIT_GUIDE_SLUG) },
  { icon: Cpu, title: 'أكواد الأعطال', text: 'اختر الكارت، واقرأ معنى الكود وأول ما تفحصه.', href: '/fault-codes' },
]

function Row({ href, title, text, icon: Icon, thumb, warn }: { href: string; title: string; text?: string; icon?: LucideIcon; thumb?: string; warn?: boolean }) {
  return (
    <Link href={href} className="focus-ring group flex h-full min-h-14 items-center gap-3 px-4 py-3 hover:bg-surface">
      {Icon && (
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${warn ? 'bg-warning-soft text-warning' : 'bg-accent text-primary'}`}>
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      {thumb && <img src={thumb} alt="" width={64} height={48} loading="lazy" className="h-12 w-16 shrink-0 rounded-lg bg-photo object-contain" />}
      <span className="min-w-0 flex-1">
        <span className="block font-bold leading-6 group-hover:text-primary">{title}</span>
        {text && <span className="mt-1 block text-sm leading-6 text-muted-foreground">{text}</span>}
      </span>
      <ChevronLeft className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  )
}

export default function GuidesHubPage() {
  const places = placeCards()
  const hydraulic = partCard(HYDRAULIC_SLUG)!
  const listed = [...new Map(places.flatMap((p) => p.parts.map((x) => [x.slug, x] as const))).values(), hydraulic]
  const updated = ALL_GUIDES.map((g) => g.updatedAt).sort().at(-1)!
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'CollectionPage', name: 'دليل صيانة المصاعد', description: DESCRIPTION, url: `${SITE_URL}/guides`, inLanguage: 'ar', dateModified: updated, image: `${SITE_URL}${partPicture(ELEVATOR_MODEL.key)}` },
      { '@type': 'ItemList', name: 'أجزاء المصعد', numberOfItems: listed.length, itemListElement: listed.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.nameAr, url: `${SITE_URL}${guideHref(x.slug)}`, image: `${SITE_URL}${x.thumb.replace('-s.webp', '.webp')}` })) },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'الرئيسية', item: SITE_URL }, { '@type': 'ListItem', position: 2, name: 'دليل صيانة المصاعد', item: `${SITE_URL}/guides` }] },
    ],
  }
  return (
    <div dir="rtl" className="container mx-auto max-w-6xl px-5 pb-16 pt-3 lg:px-8 lg:pt-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(ld) }} />
      {/* On a phone the lift comes up at once: what stands above it is one line each. */}
      <header className="grid gap-2 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-end lg:gap-8">
        <div>
          <h1 className="text-xl font-extrabold leading-tight sm:text-4xl">دليل صيانة المصاعد</h1>
          <p className="mt-2 hidden leading-7 text-muted-foreground sm:block">كل جزء تشغّله وتفكّه أمامك: كيف يعمل، ولماذا يتعطل، وكيف تتأكد قبل أن تغيّره.</p>
        </div>
        <GuideFinder entries={finderEntries()} />
      </header>

      <nav aria-label="من أين تبدأ" className="mt-2 grid grid-cols-2 gap-2 sm:mt-4 sm:grid-cols-3 sm:gap-3">
        {STARTS.map((s) => (
          // On a phone the lift, where a part is looked for, is already under this row.
          <Link key={s.title} href={s.href} className="focus-ring flex min-h-11 max-sm:last:hidden items-center justify-center gap-2 rounded-xl border border-border bg-card px-2 hover:border-primary sm:justify-start sm:gap-3 sm:px-4 sm:py-3">
            <span className="grid shrink-0 place-items-center text-primary sm:size-10 sm:rounded-lg sm:bg-accent">
              <s.icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold sm:text-base">{s.title}</span>
              <span className="hidden text-sm leading-6 text-muted-foreground sm:block">{s.text}</span>
            </span>
          </Link>
        ))}
      </nav>

      <section id="lift" aria-labelledby="lift-title" className="scroll-mt-20 pt-3 sm:pt-8">
        <h2 id="lift-title" className="sr-only font-bold sm:not-sr-only sm:text-2xl">
          أجزاء المصعد
        </h2>
        <p className="mb-3 mt-1 hidden text-sm leading-6 text-muted-foreground sm:block lg:mb-4">اختر مكانًا على المصعد لتقترب منه، أو شغّله لترى الأجزاء تعمل معًا.</p>
        <LiftMap places={places} view={GUIDE_VIEWS[ELEVATOR_MODEL.key]} />
        <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card">
          <Row href={guideHref(HYDRAULIC_SLUG)} title={hydraulic.nameAr} text="نظام آخر: زيت ومضخة بدل الحبال وثقل الموازنة." thumb={hydraulic.thumb} />
        </div>
      </section>

      <section id="faults" aria-labelledby="faults-title" className="scroll-mt-20 pt-10">
        <h2 id="faults-title" className="text-xl font-bold sm:text-2xl">
          ابدأ من العطل
        </h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">اختر ما تراه، وأجب بنعم أو لا حتى تصل إلى السبب.</p>
        <ul className="mt-3 grid overflow-hidden rounded-xl border border-border bg-border [gap:1px] sm:grid-cols-2 lg:grid-cols-3">
          {GUIDE_SYMPTOMS.map((s) => (
            <li key={s.key} className="bg-card">
              <Row href={s.to ? `/${s.to}` : guideHref(s.slug)} title={s.labelAr} />
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-x-8 lg:grid-cols-2">
        <section aria-labelledby="tools-title" className="pt-10">
          <h2 id="tools-title" className="text-xl font-bold sm:text-2xl">
            أدوات الفني
          </h2>
          <ul className="mt-3 divide-y divide-divider overflow-hidden rounded-xl border border-border bg-card">
            {TOOLS.map((t) => (
              <li key={t.href}>
                <Row {...t} />
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="owner-title" className="pt-10">
          <h2 id="owner-title" className="text-xl font-bold sm:text-2xl">
            للمالك والراكب
          </h2>
          <ul className="mt-3 divide-y divide-divider overflow-hidden rounded-xl border border-border bg-card">
            {OWNER_SLUGS.map((slug, i) => (
              <li key={slug}>
                {i === 0 ? (
                  <Row href={guideHref(slug)} icon={TriangleAlert} warn title={TRAPPED_NOW.titleAr} text={TRAPPED_NOW.lineAr} />
                ) : (
                  <Row href={guideHref(slug)} title={shortName(slug)} text={quickOf(slug)?.oneLineAr} />
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="mt-10 max-w-3xl text-sm leading-7 text-muted-foreground">
        {ALL_GUIDES.length} دليلًا، آخر تحديث{' '}
        <time dateTime={updated}>{new Date(`${updated}T00:00:00Z`).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</time>. مرجع تعليمي عام: قيم الضبط واختبارات السلامة من دليل مصنع جهازك، ولا يحل محل الفحص الدوري المعتمد.
      </p>
    </div>
  )
}

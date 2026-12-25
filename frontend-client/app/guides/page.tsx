import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, ClipboardCheck, Cpu, PhoneCall, ShieldCheck, Users, Wrench } from 'lucide-react'
import { ALL_GUIDES, guideBySlug } from '@/content/guides'
import { GUIDE_ZONES, type GuideZone } from '@/content/guides/types'
import { GUIDE_ENTRAPMENT_SLUG, GUIDE_READING_PATHS, GUIDE_SYMPTOMS } from '@/content/guides/hub'
import { SAFETY_GUIDE_SLUG, VISIT_GUIDE_SLUG } from '@/content/guides/tech'
import { GuideHubGrid } from '@/components/guides/GuideHubGrid'
import { GuideExplorer } from '@/components/guides/GuideExplorer'
import { GuideHubProvider } from '@/components/guides/GuideHubState'
import {
  GuideHeroSearch,
  GuideHoistwayIndex,
} from '@/components/guides/GuideHubHero'
import { guideHref, splitGuideTitle, toHubGuide } from '@/components/guides/hub-data'
import { SITE_URL } from '@/lib/seo/site'

export const metadata: Metadata = {
  title: { absolute: 'دليل أعطال وصيانة المصاعد للمالك والفني | مونترا' },
  description:
    'افهم أعطال المصعد والتصرف الآمن عند حدوثها. أدلة للكهرباء والميكانيكا والأبواب، إرشادات للمالك، ومراجع فنية مع نموذج ثلاثي الأبعاد.',
  alternates: { canonical: `${SITE_URL}/guides` },
  openGraph: {
    images: [
      {
        url: '/images/guides/guides-og.png',
        width: 1200,
        height: 630,
        alt: 'دليل صيانة المصاعد من Montra',
      },
    ],
  },
}

// Symptom chips and reading paths are shared with the customer app (packages/guides/hub.ts).
const SYMPTOMS: [string, string][] = GUIDE_SYMPTOMS.map((s) => [s.labelAr, s.to ? `/${s.to}` : guideHref(s.slug)])
// A technician's three doors: the code on the card, the safety chain, the visit.
const TECH_TOOLS = [
  { icon: Cpu, title: 'أكواد الأعطال', text: 'اقرأ الكود الظاهر على الكارت، واعرف من أين تبدأ.', href: '/fault-codes' },
  { icon: ShieldCheck, title: 'دائرة الأمان', text: 'استوب، ثم شوكة، ثم كالون: أين الفصل؟', href: guideHref(SAFETY_GUIDE_SLUG) },
  { icon: ClipboardCheck, title: 'فحوص زيارة الصيانة', text: 'قائمة مرتبة من غرفة الماكينة إلى الحفرة.', href: guideHref(VISIT_GUIDE_SLUG) },
]
const PATH_ICONS = { owner: Users, technician: Wrench } as const
const PATHS = GUIDE_READING_PATHS.map((p) => ({
  icon: PATH_ICONS[p.key],
  audience: p.audienceAr,
  title: p.titleAr,
  text: p.textAr,
  slugs: p.slugs,
}))

const ar = (n: number) => n.toLocaleString('ar-EG-u-nu-latn')

export default function GuidesHubPage() {
  const hubGuides = ALL_GUIDES.map(toHubGuide)
  const zoneCounts = Object.fromEntries(
    GUIDE_ZONES.map((z) => [z, ALL_GUIDES.filter((g) => g.zone === z).length]),
  ) as Record<GuideZone, number>
  const lastUpdated = ALL_GUIDES.map((g) => g.updatedAt).sort().at(-1)!

  return (
    <GuideHubProvider>
      <div dir="rtl" className="pb-20">
        <section className="relative overflow-hidden bg-scrim text-scrim-foreground">
          {/* faint blueprint grid, the only decoration on the page */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                'linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)',
              backgroundSize: '32px 32px',
              maskImage:
                'radial-gradient(ellipse at 30% 50%, black 30%, transparent 75%)',
            }}
          />
          <div className="container relative mx-auto grid grid-cols-1 max-w-7xl items-center gap-12 px-5 py-8 md:py-11 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:px-8 lg:py-14">
            <div>
              <nav
                aria-label="مسار التنقل"
                className="mb-8 text-sm text-scrim-foreground/60"
              >
                <Link href="/" className="hover:text-scrim-foreground">
                  الرئيسية
                </Link>
                <span className="mx-2">/</span>
                <span aria-current="page">دليل الصيانة</span>
              </nav>
              <h1 className="text-4xl font-extrabold leading-[1.3] tracking-tight sm:text-5xl lg:text-[3.5rem]">
                دليل صيانة المصاعد
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-9 text-scrim-foreground/75">
                اعرف ما يحدث داخل المصعد والتصرف الآمن عند العطل. شرح مبسّط
                للمالك والراكب، ومحاور فحص ومراجع للفني.
              </p>
              <div className="mt-8">
                <GuideHeroSearch />
              </div>
              <div className="mt-6">
                <p className="mb-3 text-sm text-scrim-foreground/60">
                  أو ابدأ من الأعطال الشائعة:
                </p>
                <ul className="flex flex-wrap gap-2">
                  {SYMPTOMS.map(([label, href]) => (
                    <li key={label}>
                      <Link
                        href={href}
                        className="inline-flex items-center rounded-md border border-scrim-foreground/20 px-4 py-2 text-sm transition-colors hover:border-electric hover:text-electric focus-visible:outline-2 focus-visible:outline-electric"
                      >
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-6 border-t border-scrim-foreground/15 pt-5 text-sm text-scrim-foreground/60">
                {ar(ALL_GUIDES.length)} دليلاً مراجَعاً، آخر تحديث{' '}
                <time dateTime={lastUpdated}>
                  {new Date(lastUpdated).toLocaleDateString('ar-EG-u-nu-latn', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </time>
              </p>
            </div>
            <GuideHoistwayIndex counts={zoneCounts} />
          </div>
        </section>

        <div className="container mx-auto max-w-6xl space-y-16 px-5 pt-8 lg:px-8">
          <aside className="flex flex-col gap-3 rounded-xl border border-warning/35 bg-warning-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <PhoneCall className="mt-1 size-5 shrink-0 text-warning" />
              <p className="text-sm leading-7">
                <strong className="font-bold">محتجز داخل المصعد الآن؟ </strong>
                اضغط زر الإنذار أو اتصل بالطوارئ، ابتعد عن الأبواب وانتظر فريق
                الإنقاذ. لا تحاول الخروج بنفسك.
              </p>
            </div>
            <Link
              href={guideHref(GUIDE_ENTRAPMENT_SLUG)}
              className="shrink-0 text-sm font-bold text-primary underline underline-offset-4"
            >
              اقرأ إرشادات الاحتجاز
            </Link>
          </aside>

          <section aria-labelledby="tech-tools">
            <h2 id="tech-tools" className="text-2xl font-bold tracking-tight md:text-3xl">
              أدوات الفني
            </h2>
            <ul className="mt-5 grid gap-3 md:grid-cols-3">
              {TECH_TOOLS.map((x) => (
                <li key={x.href}>
                  <Link href={x.href} className="focus-ring flex h-full items-start gap-4 rounded-xl border border-border bg-card p-4 hover:border-primary/50">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
                      <x.icon className="size-5" />
                    </span>
                    <span>
                      <span className="block font-bold">{x.title}</span>
                      <span className="mt-1 block text-sm leading-6 text-muted-foreground">{x.text}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <GuideHubGrid guides={hubGuides} />

          <section aria-labelledby="paths-title">
            <h2
              id="paths-title"
              className="text-2xl font-bold tracking-tight md:text-3xl"
            >
              مسارات قراءة مقترحة
            </h2>
            <p className="mt-2 max-w-2xl leading-7 text-muted-foreground">
              أدلة بالترتيب، كل دليل يمهّد لما بعده.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
              {PATHS.map((path) => {
                const Icon = path.icon
                return (
                  <div
                    key={path.audience}
                    className="rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="grid size-10 place-items-center rounded-lg bg-accent text-primary">
                        <Icon className="size-5" />
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">
                          {path.audience}
                        </p>
                        <h3 className="text-xl font-bold">{path.title}</h3>
                      </div>
                    </div>
                    <p className="mt-4 leading-7 text-muted-foreground">
                      {path.text}
                    </p>
                    <ol className="mt-5 space-y-1">
                      {path.slugs.map((slug, i) => {
                        const g = guideBySlug(slug)!
                        const [name, angle] = splitGuideTitle(g.titleAr)
                        return (
                          <li key={slug}>
                            <Link
                              href={guideHref(slug)}
                              className="group flex items-start gap-4 rounded-lg p-3 transition-colors hover:bg-accent/40"
                            >
                              <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border-strong text-sm font-bold text-primary group-hover:border-primary">
                                {ar(i + 1)}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block font-semibold group-hover:text-primary">
                                  {name}
                                </span>
                                <span className="block text-sm leading-6 text-muted-foreground">
                                  {angle}
                                </span>
                              </span>
                              <ArrowLeft className="mt-1.5 size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
                            </Link>
                          </li>
                        )
                      })}
                    </ol>
                  </div>
                )
              })}
            </div>
          </section>

          <GuideExplorer />

          <section className="flex flex-col gap-4 border-t border-border pt-8 md:flex-row md:gap-5">
            <div className="flex shrink-0 items-center gap-2 md:w-56 md:items-start">
              <ShieldCheck className="size-5 text-primary md:mt-1" />
              <h2 className="text-lg font-bold">عن هذا المرجع</h2>
            </div>
            <div>
              <p className="max-w-3xl leading-8 text-muted-foreground">
                راجعنا المحتوى تحريرياً وفنياً بالاستناد إلى مصادر المصنعين
                وإرشادات السلامة، وأزلنا القيم والإجراءات التي لا يصح تعميمها.
                كل مقال يوضح مراجعَه ونطاقها. هذا مرجع تعليمي؛ التنفيذ والضبط
                واختبارات السلامة تتبع دليل الطراز والجهة المختصة والكود المحلي،
                ولا يمثل اعتماداً لصلاحية مصعد.
              </p>
              <Link
                href={guideHref('اشتراطات-الصيانة')}
                className="mt-3 inline-flex items-center gap-2 font-semibold text-primary"
              >
                نظّم خطة صيانة موثقة
                <ArrowLeft className="size-4" />
              </Link>
            </div>
          </section>
        </div>
      </div>
    </GuideHubProvider>
  )
}

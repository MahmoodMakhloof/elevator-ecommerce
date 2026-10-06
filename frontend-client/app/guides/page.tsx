import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, PhoneCall, ShieldCheck, Users, Wrench } from 'lucide-react'
import { ALL_GUIDES, guideBySlug } from '@/content/guides'
import { GUIDE_ZONES, type GuideZone } from '@/content/guides/types'
import { Card } from '@/components/ui/card'
import { AR_CONTENT } from '@/lib/i18n/content-dir'
import { Section } from '@/components/ui/section'
import { SectionHeader } from '@/components/ui/section-header'
import { GuideHubGrid } from '@/components/guides/GuideHubGrid'
import { GuideExplorer } from '@/components/guides/GuideExplorer'
import { GuideHubProvider } from '@/components/guides/GuideHubState'
import {
  GuideHeroSearch,
  GuideHoistwayIndex,
} from '@/components/guides/GuideHubHero'
import { guideHref, splitGuideTitle, toHubGuide } from '@/components/guides/hub-data'

export const metadata: Metadata = {
  title: 'دليل صيانة المصاعد — معرفة للعميل ومرجع للفني | Montra',
  description:
    'افهم أعطال المصعد والتصرف الآمن عند حدوثها. أدلة للكهرباء والميكانيكا والأبواب، إرشادات للمالك، ومراجع فنية مع نموذج ثلاثي الأبعاد.',
  alternates: { canonical: 'https://montralift.com/guides' },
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

// Symptoms people actually type, in the order they are most often searched.
const SYMPTOMS: [string, string][] = [
  ['المصعد مش بيتحرك', 'المصعد-لا-يتحرك'],
  ['الباب مش بيقفل', 'أبواب-المصعد-لا-تغلق'],
  ['واقف بين الدورين', 'المصعد-يقف-بين-الأدوار'],
  ['صوت عالي', 'المصعد-يصدر-صوت-عالي'],
  ['بيهتز وهو ماشي', 'المصعد-يهتز'],
]

// Each path is a real reading order: read the first guide before the second.
const PATHS = [
  {
    icon: Users,
    audience: 'للمالك والراكب',
    title: 'لاحظ، سجّل، بلّغ.',
    text: 'استخدام آمن، علامات تستدعي إيقاف المصعد، وخطة صيانة تحاسب عليها الشركة.',
    slugs: [
      'إرشادات-استخدام-المصعد',
      'المصعد-يقف-بين-الأدوار',
      'اشتراطات-الصيانة',
    ],
  },
  {
    icon: Wrench,
    audience: 'للفني المؤهل',
    title: 'افحص بالدليل، لا بالتخمين.',
    text: 'من قراءة المخطط إلى كود الخطأ: اربط العَرَض بالقياس قبل تغيير أي قطعة.',
    slugs: ['دوائر-الجهد', 'كارتة-التشغيل', 'الانفرتر'],
  },
]

const ar = (n: number) => n.toLocaleString('ar-EG')

export default function GuidesHubPage() {
  const hubGuides = ALL_GUIDES.map(toHubGuide)
  const zoneCounts = Object.fromEntries(
    GUIDE_ZONES.map((z) => [z, ALL_GUIDES.filter((g) => g.zone === z).length]),
  ) as Record<GuideZone, number>
  const lastUpdated = ALL_GUIDES.map((g) => g.updatedAt).sort().at(-1)!

  return (
    <GuideHubProvider>
      {/* Hub content is Arabic-only: keep it RTL even when the UI is English. */}
      <div {...AR_CONTENT}>
      <header className="relative isolate overflow-hidden bg-navy text-navy-foreground">
        {/* faint blueprint grid, the only decoration on the page */}
        <div aria-hidden className="blueprint-grid absolute inset-0 -z-10" />
        <div className="container mx-auto grid max-w-7xl items-center gap-10 px-4 py-10 sm:px-6 md:py-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:px-8 lg:py-20">
          <div className="min-w-0">
            <nav
              aria-label="مسار التنقل"
              className="mb-4 flex items-center gap-2 text-caption text-navy-foreground/75 md:mb-6"
            >
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded hover:text-navy-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                الرئيسية
              </Link>
              <span aria-hidden>/</span>
              <span aria-current="page">دليل الصيانة</span>
            </nav>
            <h1 className="text-display text-navy-foreground">
              دليل صيانة المصاعد
            </h1>
            <p className="mt-4 max-w-xl text-body leading-8 text-navy-foreground/80 md:text-lg md:leading-9">
              اعرف ما يحدث داخل المصعد والتصرف الآمن عند العطل. شرح مبسّط
              للمالك والراكب، ومحاور فحص ومراجع للفني.
            </p>
            <div className="mt-7">
              <GuideHeroSearch />
            </div>
            <div className="mt-6">
              <p className="mb-3 text-small text-navy-foreground/75">
                أو ابدأ من اللي بتشوفه:
              </p>
              <ul className="flex flex-wrap gap-2">
                {SYMPTOMS.map(([label, slug]) => (
                  <li key={slug}>
                    <Link
                      href={guideHref(slug)}
                      className="inline-flex min-h-11 items-center rounded-full border border-navy-foreground/25 px-4 text-small transition-colors hover:border-electric hover:text-electric focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-8 border-t border-navy-foreground/15 pt-5 text-small text-navy-foreground/75 md:mt-10">
              {ar(ALL_GUIDES.length)} دليلاً مراجَعاً، آخر تحديث{' '}
              <time dateTime={lastUpdated}>
                {new Date(lastUpdated).toLocaleDateString('ar-EG', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </time>
            </p>
          </div>
          <GuideHoistwayIndex counts={zoneCounts} />
        </div>
      </header>

      <Section className="pt-6 md:pt-10">
        <aside className="mb-10 flex flex-col gap-3 rounded-md border border-warning/35 bg-warning-soft px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 md:mb-14">
          <div className="flex items-start gap-3">
            <PhoneCall className="mt-1 size-5 shrink-0 text-warning" aria-hidden />
            <p className="text-small leading-7">
              <strong className="font-bold">محتجز داخل المصعد الآن؟ </strong>
              اضغط زر الإنذار أو اتصل بالطوارئ، ابتعد عن الأبواب وانتظر فريق
              الإنقاذ. لا تحاول الخروج بنفسك.
            </p>
          </div>
          <Link
            href={guideHref('المصعد-يقف-بين-الأدوار')}
            className="inline-flex min-h-11 shrink-0 items-center text-small font-bold text-primary underline underline-offset-4"
          >
            اقرأ إرشادات الاحتجاز
          </Link>
        </aside>

        <GuideHubGrid guides={hubGuides} />
      </Section>

      <Section tone="surface">
        <SectionHeader
          title="مسارات قراءة مقترحة"
          description="ثلاثة أدلة بالترتيب، كل واحد يمهّد للي بعده."
        />
        <div className="mt-6 grid gap-4 md:mt-8 md:grid-cols-2 md:gap-5">
          {PATHS.map((path) => {
            const Icon = path.icon
            return (
              <Card key={path.audience} className="p-5 md:p-6">
                <div className="flex items-center gap-3">
                  <div className="grid size-10 shrink-0 place-items-center rounded bg-accent text-primary">
                    <Icon className="size-5" aria-hidden />
                  </div>
                  <div>
                    <p className="text-small text-muted-foreground">
                      {path.audience}
                    </p>
                    <h3 className="text-h3 text-foreground">{path.title}</h3>
                  </div>
                </div>
                <p className="mt-4 text-body leading-7 text-muted-foreground">
                  {path.text}
                </p>
                <ol className="mt-4 space-y-1">
                  {path.slugs.map((slug, i) => {
                    const g = guideBySlug(slug)!
                    const [name, angle] = splitGuideTitle(g.titleAr)
                    return (
                      <li key={slug}>
                        <Link
                          href={guideHref(slug)}
                          className="group -mx-2 flex items-start gap-4 rounded p-2 py-3 transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:mx-0 sm:p-3"
                        >
                          <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border-strong text-small font-bold text-primary group-hover:border-primary">
                            {ar(i + 1)}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold group-hover:text-primary">
                              {name}
                            </span>
                            <span className="block text-small leading-6 text-muted-foreground">
                              {angle}
                            </span>
                          </span>
                          <ArrowLeft className="mt-1.5 size-4 shrink-0 text-muted-foreground group-hover:text-primary ltr:rotate-180" aria-hidden />
                        </Link>
                      </li>
                    )
                  })}
                </ol>
              </Card>
            )
          })}
        </div>
      </Section>

      <Section>
        <GuideExplorer />

        <div className="mt-14 flex flex-col gap-4 border-t border-border pt-8 md:mt-20 md:flex-row md:gap-8">
          <div className="flex shrink-0 items-center gap-2 md:w-56 md:items-start">
            <ShieldCheck className="size-5 text-primary md:mt-1" aria-hidden />
            <h2 className="text-h3 text-foreground">عن هذا المرجع</h2>
          </div>
          <div>
            <p className="max-w-[68ch] text-body leading-8 text-muted-foreground">
              راجعنا المحتوى تحريرياً وفنياً بالاستناد إلى مصادر المصنعين
              وإرشادات السلامة، وأزلنا القيم والإجراءات التي لا يصح تعميمها.
              كل مقال يوضح مراجعَه ونطاقها. هذا مرجع تعليمي؛ التنفيذ والضبط
              واختبارات السلامة تتبع دليل الطراز والجهة المختصة والكود المحلي،
              ولا يمثل اعتماداً لصلاحية مصعد.
            </p>
            <Link
              href={guideHref('اشتراطات-الصيانة')}
              className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-primary"
            >
              نظّم خطة صيانة موثقة
              <ArrowLeft className="size-4 ltr:rotate-180" aria-hidden />
            </Link>
          </div>
        </div>
      </Section>
      </div>
    </GuideHubProvider>
  )
}

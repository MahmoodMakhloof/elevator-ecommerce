import type { Metadata } from 'next'
import Link from 'next/link'
import { Search, Crosshair, Lightbulb, Wrench, CheckCircle2, ShoppingCart } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ALL_GUIDES } from '@/content/guides'
import { GuideHubGrid } from '@/components/guides/GuideHubGrid'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { toArabicDigits } from '@/lib/utils'

export const metadata: Metadata = {
  title: 'دليل صيانة المصاعد — تشخيص وإصلاح الأعطال | Montra',
  description:
    'دليل عملي شامل لفنّي المصاعد: تشخيص وإصلاح أعطال المصاعد الكهربائية والميكانيكية خطوة بخطوة، مع تحذيرات الأمان وقطع الغيار المناسبة من Montra.',
  alternates: { canonical: 'https://montralift.com/guides' },
}

const METHOD: { icon: LucideIcon; n: string; titleAr: string; descAr: string }[] = [
  { icon: Search, n: '١', titleAr: 'تحديد العطل', descAr: 'كهربائي ولا ميكانيكي؟ ومن أنهي جزء.' },
  { icon: Crosshair, n: '٢', titleAr: 'حصر العطل', descAr: 'تضييقه في قطعة غيار واحدة بالأفوميتر.' },
  { icon: Lightbulb, n: '٣', titleAr: 'سبب العطل', descAr: 'تعرف إيه اللي ودّى للعطل عشان مايتكررش.' },
  { icon: Wrench, n: '٤', titleAr: 'إصلاح العطل', descAr: 'إصلاح أو استبدال بطريقة منظّمة وآمنة.' },
  { icon: CheckCircle2, n: '٥', titleAr: 'متابعة العطل', descAr: 'تشغيل ومراقبة للتأكد إن العطل زال.' },
]

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-2xl font-bold text-electric md:text-3xl">{value}</span>
      <span className="text-ink-foreground/70">{label}</span>
    </div>
  )
}

export default function GuidesHubPage() {
  const total = ALL_GUIDES.length

  return (
    <div dir="rtl" className="min-h-screen pb-20">
      {/* ── HERO ───────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-ink pb-24 pt-20 text-ink-foreground md:pb-28 md:pt-24">
        <div className="blueprint-grid pointer-events-none absolute inset-0" aria-hidden />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-ink/40 to-ink"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -top-32 left-1/2 size-[34rem] -translate-x-1/2 rounded-full bg-electric/15 blur-3xl"
          aria-hidden
        />
        <div className="container relative z-10 mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <div className="flex justify-center">
              <Badge variant="electric" className="bg-electric/15">
                <Wrench className="size-3.5" />
                مرجع فنّيي المصاعد
              </Badge>
            </div>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl lg:text-6xl">
              دليل صيانة المصاعد
            </h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              تشخيص وإصلاح أعطال المصاعد الكهربائية والميكانيكية خطوة بخطوة — بأسلوب عملي،
              تحذيرات أمان واضحة، وقطع الغيار اللي محتاجها لكل إصلاح.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 pt-2 text-sm">
              <Stat value={toArabicDigits(total)} label="دليل صيانة" />
              <Stat value="٥" label="خطوات لكل عطل" />
              <Stat value="٢٤/٧" label="استشارة بالشات بوت" />
            </div>
          </div>
        </div>
      </section>

      <div className="container relative z-10 mx-auto -mt-12 space-y-16 px-4 sm:px-6 lg:px-8">
        {/* ── 5-STEP METHOD ───────────────────────────────── */}
        <section className="mx-auto max-w-6xl rounded-2xl border border-border bg-card p-6 shadow-sm md:p-8">
          <div className="mb-6 text-center">
            <h2 className="text-xl font-bold md:text-2xl">طريقة التعامل مع أي عطل — في ٥ خطوات</h2>
            <p className="mt-1 text-sm text-muted-foreground">كل دليل في الموقع مبني على نفس الإطار المنظّم</p>
          </div>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {METHOD.map((s) => {
              const Icon = s.icon
              return (
                <li key={s.n} className="relative rounded-xl border border-border/60 bg-background p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-electric/10 text-electric">
                      <Icon className="size-5" />
                    </span>
                    <span className="text-3xl font-bold leading-none text-electric/25">{s.n}</span>
                  </div>
                  <div className="font-bold">{s.titleAr}</div>
                  <p className="mt-1 text-xs leading-6 text-muted-foreground">{s.descAr}</p>
                </li>
              )
            })}
          </ol>
        </section>

        {/* ── GUIDES BY CATEGORY ──────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <GuideHubGrid guides={ALL_GUIDES} />
        </section>

        {/* ── STORE CTA ───────────────────────────────────── */}
        <section className="mx-auto max-w-6xl">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-ink p-8 text-ink-foreground md:p-10">
            <div className="blueprint-grid pointer-events-none absolute inset-0" aria-hidden />
            <div
              className="pointer-events-none absolute -bottom-24 left-0 size-[20rem] rounded-full bg-electric/15 blur-3xl"
              aria-hidden
            />
            <div className="relative z-10 flex flex-col items-center gap-5 text-center md:flex-row md:items-center md:justify-between md:text-right">
              <div>
                <h2 className="text-xl font-bold md:text-2xl">محتاج قطعة غيار للإصلاح؟</h2>
                <p className="mt-1 max-w-xl text-ink-foreground/75">
                  كل قطع غيار المصاعد من موردين معتمدين، بسعر وتوفّر واضح ووساطة كاملة من مونترا.
                </p>
              </div>
              <Button size="lg" variant="electric" className="shrink-0" asChild>
                <Link href="/items">
                  <ShoppingCart className="size-5" />
                  تصفّح قطع الغيار
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

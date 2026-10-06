'use client'
import { useState, useSyncExternalStore } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import type { GuideZone } from '@/content/guides/types'
import { HoistwayDrawing } from './HoistwayDrawing'
import { ArrowLeft, Box } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

// three.js (the 3D model) is only requested once `Model` renders, and `Model`
// only renders from md up after an explicit tap, so phones never download it.
const Model = dynamic(() => import('./ElevatorModel'), {
  ssr: false,
  loading: () => <div className="h-[420px] rounded-lg bg-scrim lg:h-[450px]" />,
})

const MD_QUERY = '(min-width: 768px)'
function subscribeMd(cb: () => void) {
  const mql = window.matchMedia(MD_QUERY)
  mql.addEventListener('change', cb)
  return () => mql.removeEventListener('change', cb)
}
/** true from the md breakpoint up; false on the server and on phones. */
function useIsMdUp() {
  return useSyncExternalStore(
    subscribeMd,
    () => window.matchMedia(MD_QUERY).matches,
    () => false,
  )
}
const PARTS: {
  key: string
  zone: GuideZone
  name: string
  slug: string
  text: string
  note: string
}[] = [
  {
    key: 'traction',
    zone: 'machine',
    name: 'ماكينة الجر',
    slug: 'محرك-المصعد',
    text: 'المحرك يوفّر الحركة، والفرامل تثبّت منظومة الجر وفق تسلسل التحكم. قد تكون الماكينة بتروس أو دون تروس.',
    note: 'الفرامل ليست هي جهاز الإمساك بالقضبان.',
  },
  {
    key: 'ropes',
    zone: 'machine',
    name: 'الحبال والثقل الموازن',
    slug: 'الجير-بوكس',
    text: 'الحبال تنقل قوة الجر بين الماكينة والكابينة والثقل الموازن. فحصها يشمل التآكل والشد والنهايات والطارات.',
    note: 'معايير استبعاد الحبال تعتمد على نوعها والكود المطبق.',
  },
  {
    key: 'doors',
    zone: 'landing',
    name: 'الأبواب والأقفال',
    slug: 'أقفال-الأبواب',
    text: 'باب الكابينة وباب الدور يعملان معاً، وتراقب منظومة التحكم حالة الغلق والقفل قبل السماح بالحركة المعتادة.',
    note: 'إغلاق الباب ظاهرياً لا يثبت تعشيق القفل.',
  },
  {
    key: 'rails',
    zone: 'shaft',
    name: 'قضبان التوجيه',
    slug: 'المصعد-يهتز',
    text: 'توجّه الكابينة والثقل الموازن عبر أحذية أو بكرات توجيه. يعمل جهاز الإمساك على القضبان عند تفعيله في النظام المصمم لذلك.',
    note: 'التزييت يتبع نوع التوجيه وجهاز الإمساك.',
  },
  {
    key: 'control',
    zone: 'controller',
    name: 'لوحة التحكم',
    slug: 'كارتة-التشغيل',
    text: 'تجمع الطلبات وإشارات الموضع والأمان وتنسّق تشغيل الأجهزة. كود الخطأ نقطة بداية للتشخيص وليس حكم استبدال.',
    note: 'لا تُجسّر مداخل الأمان لمحاكاة التشغيل.',
  },
  {
    key: 'cabin',
    zone: 'cabin',
    name: 'الكابينة والركاب',
    slug: 'إرشادات-استخدام-المصعد',
    text: 'مساحة الركاب، وبها لوحة الطلبات ووسيلة طلب المساعدة. التزم بالحمولة وانتبه لمستوى الأرضية عند الدخول والخروج.',
    note: 'عند الاحتجاز: اطلب المساعدة وانتظر الإنقاذ المؤهل.',
  },
]
export function GuideExplorer() {
  const [selected, setSelected] = useState('traction')
  const [enabled, setEnabled] = useState(false)
  const mdUp = useIsMdUp()
  const part = PARTS.find((p) => p.key === selected)!
  return (
    <Card
      id="explore-elevator"
      className="scroll-mt-[calc(var(--header-h)+1rem)] p-5 md:p-8"
    >
      <div className="mb-6 max-w-2xl">
        <h2 className="text-h2 text-foreground">اعرف مكان الجزء وافهم دوره</h2>
        <p className="mt-2 text-body leading-7 text-muted-foreground">
          {mdUp
            ? 'اختر جزءاً لتقرأ وظيفته، أو شغّل النموذج ثلاثي الأبعاد وحرّكه بيدك.'
            : 'اختر جزءاً لتعرف مكانه في المصعد وتقرأ وظيفته.'}
        </p>
      </div>
      <div className="grid items-center gap-6 md:gap-7 lg:grid-cols-2">
        <div>
          {mdUp && enabled ? (
            <Model selected={selected} zone={part.zone} />
          ) : mdUp ? (
            <button
              type="button"
              onClick={() => setEnabled(true)}
              className="group relative block h-[420px] w-full overflow-hidden rounded-lg bg-scrim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-[450px]"
              aria-label="تشغيل نموذج المصعد ثلاثي الأبعاد"
            >
              <HoistwayDrawing
                active={part.zone}
                showCallouts={false}
                className="absolute inset-0 size-full p-6"
              />
              <span className="absolute inset-x-8 bottom-6 inline-flex min-h-11 items-center justify-center gap-2 rounded border border-scrim-foreground/25 bg-scrim/90 px-5 py-3 font-semibold text-scrim-foreground transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground">
                <Box className="size-5" aria-hidden />
                استكشف النموذج ثلاثي الأبعاد
              </span>
            </button>
          ) : (
            // Phones: the same line drawing, static and light — no WebGL.
            <div className="relative mx-auto h-[280px] w-full max-w-sm overflow-hidden rounded-lg bg-scrim md:h-[420px] md:max-w-none lg:h-[450px]">
              <HoistwayDrawing
                active={part.zone}
                showCallouts={false}
                className="absolute inset-0 size-full p-5"
                title={`مقطع مبسّط لمصعد جر، الجزء المميّز: ${part.name}`}
              />
            </div>
          )}
          <p className="mt-3 text-caption leading-6 text-muted-foreground">
            تصور مبسّط لمصعد جر، لا يوضح كل أجهزة الأمان ولا يُستخدم كمخطط
            تركيب. الترتيب يختلف في المصاعد الهيدروليكية والتصاميم الأخرى.
          </p>
        </div>
        <div>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="أجزاء المصعد">
            {PARTS.map((p) => {
              const on = p.key === selected
              return (
                <Button
                  key={p.key}
                  type="button"
                  variant={on ? 'secondary' : 'outline'}
                  aria-pressed={on}
                  onClick={() => setSelected(p.key)}
                  className={`h-auto min-h-11 justify-start whitespace-normal px-3 py-2.5 text-start font-medium shadow-none ${on ? 'border-primary bg-accent text-primary hover:bg-accent' : 'border-border'}`}
                >
                  {p.name}
                </Button>
              )
            })}
          </div>
          <div className="mt-6" aria-live="polite">
            <h3 className="text-h3 text-foreground">{part.name}</h3>
            <p className="mt-3 text-body leading-8 text-muted-foreground">{part.text}</p>
            <p className="mt-4 rounded bg-warning-soft p-4 text-small leading-7">
              {part.note}
            </p>
            <Link
              href={`/guides/${encodeURIComponent(part.slug)}`}
              className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-primary"
            >
              افتح الدليل المرتبط
              <ArrowLeft className="size-4 ltr:rotate-180" aria-hidden />
            </Link>
          </div>
        </div>
      </div>
    </Card>
  )
}

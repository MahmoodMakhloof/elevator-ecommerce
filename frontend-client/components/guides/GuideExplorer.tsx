'use client'
import { useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import type { GuideZone } from '@/content/guides/types'
import { HoistwayDrawing } from './HoistwayDrawing'
import { ArrowLeft } from 'lucide-react'
const Model = dynamic(() => import('./ElevatorModel'), {
  ssr: false,
  loading: () => (
    <div className="h-[360px] rounded-xl bg-scrim sm:h-[450px]" />
  ),
})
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
    text: 'المحرك يوفّر الحركة، والفرامل تثبّت منظومة الجر وفق تسلسل التحكم. قد تكون الماكينة ترتّب أو دون تروس.',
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
  const part = PARTS.find((p) => p.key === selected)!
  return (
    <section
      id="explore-elevator"
      className="scroll-mt-28 rounded-xl border border-border bg-card p-5 md:p-6"
    >
      <div className="mb-6 max-w-2xl">
        <h2 className="text-2xl font-bold tracking-tight md:text-3xl">
          اعرف مكان الجزء وافهم دوره
        </h2>
        <p className="mt-2 leading-7 text-muted-foreground">
          اختر جزءاً لتقرأ وظيفته، أو شغّل النموذج ثلاثي الأبعاد وحرّكه بيدك.
        </p>
      </div>
      <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-2">
        <div>
          {enabled ? (
            <Model selected={selected} zone={part.zone} />
          ) : (
            <button
              onClick={() => setEnabled(true)}
              className="group relative block h-[360px] w-full overflow-hidden rounded-xl bg-scrim sm:h-[450px]"
              aria-label="تشغيل نموذج المصعد ثلاثي الأبعاد"
            >
              <HoistwayDrawing
                active={part.zone}
                showCallouts={false}
                className="absolute inset-0 size-full p-4"
              />
              <span className="absolute bottom-6 inset-x-8 rounded-lg border border-scrim-foreground/25 bg-scrim/90 px-5 py-3 font-semibold text-scrim-foreground transition-colors group-hover:border-electric group-hover:bg-electric group-hover:text-electric-foreground">
                استكشف النموذج ثلاثي الأبعاد
              </span>
            </button>
          )}
          <p className="mt-3 text-xs leading-6 text-muted-foreground">
            تصور مبسّط لمصعد جر، لا يوضح كل أجهزة الأمان ولا يُستخدم كمخطط
            تركيب. الترتيب يختلف في المصاعد الهيدروليكية والتصاميم الأخرى.
          </p>
        </div>
        <div>
          <div className="grid grid-cols-2 gap-2" aria-label="أجزاء المصعد">
            {PARTS.map((p) => (
              <button
                key={p.key}
                aria-pressed={selected === p.key}
                onClick={() => setSelected(p.key)}
                className={`rounded-lg border px-3 py-3 text-start text-sm transition-colors ${p.key === selected ? 'border-primary bg-accent text-primary' : 'border-border hover:bg-muted'}`}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div className="mt-6" aria-live="polite">
            <h3 className="text-xl font-bold">{part.name}</h3>
            <p className="mt-3 leading-8 text-muted-foreground">{part.text}</p>
            <p className="mt-4 rounded-lg bg-warning-soft p-4 text-sm leading-7">
              {part.note}
            </p>
            <Link
              href={`/guides/${encodeURIComponent(part.slug)}`}
              className="mt-5 inline-flex items-center gap-2 font-semibold text-primary"
            >
              افتح الدليل المرتبط
              <ArrowLeft className="size-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

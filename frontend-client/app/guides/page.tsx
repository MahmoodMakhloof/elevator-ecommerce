import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import {
  ArrowLeft,
  ArrowDown,
  BookOpen,
  ShieldCheck,
  Users,
  Wrench,
  PhoneCall,
} from 'lucide-react'
import { ALL_GUIDES } from '@/content/guides'
import { GuideHubGrid } from '@/components/guides/GuideHubGrid'
import { GuideExplorer } from '@/components/guides/GuideExplorer'

export const metadata: Metadata = {
  title: 'دليل صيانة المصاعد — معرفة للعميل ومرجع للفني | Montra',
  description:
    'افهم أعطال المصعد والتصرف الآمن عند حدوثها. أدلة للكهرباء والميكانيكا والأبواب، إرشادات للمالك، ومراجع فنية مع نموذج ثلاثي الأبعاد.',
  alternates: { canonical: 'https://montralift.com/guides' },
  openGraph: {
    images: [
      {
        url: '/images/guides/elevator-cutaway.webp',
        width: 1100,
        height: 1100,
        alt: 'دليل صيانة المصاعد',
      },
    ],
  },
}
const quick = [
  ['المصعد مش بيتحرك', 'المصعد-لا-يتحرك'],
  ['الباب مش بيقفل', 'أبواب-المصعد-لا-تغلق'],
  ['صوت غير معتاد', 'المصعد-يصدر-صوت-عالي'],
  ['اهتزاز أثناء الحركة', 'المصعد-يهتز'],
]
export default function GuidesHubPage() {
  return (
    <div dir="rtl" className="pb-20">
      <section className="relative overflow-hidden bg-scrim text-scrim-foreground">
        <div className="container relative mx-auto grid max-w-7xl items-center gap-4 px-5 py-10 md:py-16 lg:grid-cols-[1.1fr_1fr] lg:px-8">
          <div className="relative z-10 py-5">
            <nav className="mb-10 text-xs text-scrim-foreground/65">
              <Link href="/" className="hover:underline">
                الرئيسية
              </Link>
              <span className="mx-3">/</span>مركز المعرفة
            </nav>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-scrim-foreground/20 px-4 py-2 text-sm">
              <BookOpen className="size-4" />
              معرفة أوضح. استخدام أكثر أماناً.
            </p>
            <h1 className="text-4xl font-bold leading-[1.4] tracking-tight sm:text-5xl lg:text-6xl">
              دليل صيانة
              <br />
              <span className="text-scrim-foreground/65">المصاعد.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-9 text-scrim-foreground/75">
              افهم ما يحدث داخل المصعد، واعرف التصرف الصحيح. محتوى للعميل
              والمالك، ومحاور فحص ومراجع للفني.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a
                href="#guide-library"
                className="inline-flex items-center gap-3 rounded-xl bg-electric px-6 py-3.5 font-bold text-electric-foreground"
              >
                ابحث عن المشكلة
                <ArrowLeft className="size-4" />
              </a>
              <a
                href="#explore-elevator"
                className="inline-flex items-center gap-3 rounded-xl border border-scrim-foreground/25 px-6 py-3.5"
              >
                استكشف المصعد
                <ArrowDown className="size-4" />
              </a>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 border-t border-scrim-foreground/15 pt-5 text-xs text-scrim-foreground/70">
              <span>٢٦ دليلاً منظّماً</span>
              <span>مصادر فنية واضحة</span>
              <span>آخر تحديث: ٢٢ سبتمبر ٢٠٢٦</span>
            </div>
          </div>
          <figure className="relative mx-auto w-full max-w-lg">
            <Image
              src="/images/guides/elevator-cutaway.webp"
              alt="تصور ثلاثي الأبعاد لمصعد جر يوضح الكابينة وحبال التعليق والماكينة"
              width={1100}
              height={1100}
              priority
              sizes="(max-width: 1024px) 90vw, 520px"
              className="w-full rounded-3xl"
            />
            <figcaption className="mt-2 text-center text-xs text-scrim-foreground/60">
              من الكابينة إلى ماكينة الجر — افهم الصورة كاملة
            </figcaption>
          </figure>
        </div>
      </section>
      <div className="container mx-auto max-w-6xl space-y-14 px-5 pt-8 lg:px-8">
        <section className="flex flex-col gap-4 rounded-2xl border border-warning/30 bg-warning-soft p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <PhoneCall className="mt-1 size-5 shrink-0 text-warning" />
            <div>
              <h2 className="font-bold">محتجز داخل المصعد الآن؟</h2>
              <p className="mt-1 text-sm leading-7">
                استخدم الإنذار أو الاتصال، وابتعد عن الأبواب وانتظر فريق
                الإنقاذ. لا تحاول الخروج بنفسك.
              </p>
            </div>
          </div>
          <Link
            href={`/guides/${encodeURIComponent('المصعد-يقف-بين-الأدوار')}`}
            className="shrink-0 text-sm font-bold text-primary underline underline-offset-4"
          >
            اقرأ إرشادات الاحتجاز
          </Link>
        </section>
        <section>
          <div className="mb-5 flex items-end justify-between gap-4">
            <h2 className="text-xl font-bold">ما الذي تلاحظه؟</h2>
            <span className="text-xs text-muted-foreground">
              مسارات سريعة للبدء
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {quick.map(([label, slug], i) => (
              <Link
                key={slug}
                href={`/guides/${encodeURIComponent(slug)}`}
                className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-card p-5 hover:border-primary"
              >
                <span className="text-xs text-muted-foreground">0{i + 1}</span>
                <span className="text-sm font-semibold">{label}</span>
                <ArrowLeft className="size-4 text-primary" />
              </Link>
            ))}
          </div>
        </section>
        <section className="grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-7">
            <Users className="mb-5 size-7 text-primary" />
            <p className="mb-2 text-xs text-muted-foreground">للعميل والمالك</p>
            <h2 className="text-2xl font-bold">لاحظ. سجّل. بلّغ.</h2>
            <p className="mt-3 leading-8 text-muted-foreground">
              تعرف على الاستخدام السليم وعلامات الخطر، وجهّز بلاغاً يساعد الفني.
              متابعة الصيانة تبدأ بتقرير واضح لكل زيارة.
            </p>
            <Link
              href={`/guides/${encodeURIComponent('إرشادات-استخدام-المصعد')}`}
              className="mt-5 inline-flex items-center gap-2 font-semibold text-primary"
            >
              ابدأ بالاستخدام الآمن
              <ArrowLeft className="size-4" />
            </Link>
          </div>
          <div className="rounded-2xl border border-border bg-accent/40 p-7">
            <Wrench className="mb-5 size-7 text-primary" />
            <p className="mb-2 text-xs text-muted-foreground">للفني المؤهل</p>
            <h2 className="text-2xl font-bold">افحص بالدليل، لا بالتخمين.</h2>
            <p className="mt-3 leading-8 text-muted-foreground">
              اربط العَرَض بالقياس والمخطط. افهم حدود الاختبار، وطابق مواصفات
              القطعة، ووثّق التحقق قبل إعادة الخدمة.
            </p>
            <Link
              href={`/guides/${encodeURIComponent('دوائر-الجهد')}`}
              className="mt-5 inline-flex items-center gap-2 font-semibold text-primary"
            >
              راجع أساسيات القياس
              <ArrowLeft className="size-4" />
            </Link>
          </div>
        </section>
        <GuideExplorer />
        <GuideHubGrid guides={ALL_GUIDES} />
        <section className="rounded-2xl border border-border bg-card p-7">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            <h2 className="text-xl font-bold">كيف تستخدم هذا المرجع؟</h2>
          </div>
          <p className="mt-3 max-w-4xl leading-8 text-muted-foreground">
            راجعنا المحتوى تحريرياً وفنياً بالاستناد إلى مصادر المصنعين وإرشادات
            السلامة، وأزلنا القيم والإجراءات التي لا يصح تعميمها. كل مقال يوضح
            مراجعَه ونطاقها. هذا مرجع تعليمي؛ التنفيذ والضبط واختبارات السلامة
            تتبع دليل الطراز والجهة المختصة والكود المحلي، ولا يمثل اعتماداً
            لصلاحية مصعد.
          </p>
          <Link
            href={`/guides/${encodeURIComponent('اشتراطات-الصيانة')}`}
            className="mt-4 inline-flex items-center gap-2 font-semibold text-primary"
          >
            نظّم خطة صيانة موثقة
            <ArrowLeft className="size-4" />
          </Link>
        </section>
      </div>
    </div>
  )
}

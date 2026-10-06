import { ArrowLeft, CircleCheck, ScanLine, ShieldCheck } from 'lucide-react'
import type { GuideCategory } from '@/content/guides/types'

export function GuideConceptDiagram({ category }: { category: GuideCategory }) {
  const electrical = category === 'electrical'
  const blocks = electrical
    ? [
        ['المصدر والحماية', 'جهد التغذية وتصنيف الحماية'],
        ['الأمر وشروط الأمان', 'حالات المداخل وسجل الأحداث'],
        ['الحمل والاستجابة', 'القياس ووظيفة المكوّن'],
      ]
    : category === 'mechanical'
      ? [
          ['ماكينة وفرامل', 'الحركة والثبات حسب التصميم'],
          ['تعليق وتوجيه', 'الحبال والطارات والقضبان'],
          ['أجهزة أمان', 'منظومة متكاملة متعددة الوظائف'],
        ]
      : [
          ['لاحظ من مكان آمن', 'الوقت والطابق ووصف الحالة'],
          ['أبلغ المختص', 'حالة الركاب أولاً'],
          ['تابع النتيجة', 'تقرير فحص وحالة الخدمة'],
        ]
  const icons = [ScanLine, ShieldCheck, CircleCheck]
  return (
    <figure className="overflow-hidden rounded-md border border-border bg-accent/30 p-5 md:p-6">
      <figcaption className="mb-5 text-h3 text-foreground">
        {electrical
          ? 'خريطة التفكير في العطل الكهربائي'
          : category === 'mechanical'
            ? 'افهم المنظومة قبل فحص الجزء'
            : 'من الملاحظة إلى المتابعة'}
      </figcaption>
      <div className="grid gap-3 sm:grid-cols-3">
        {blocks.map(([title, body], i) => {
          const Icon = icons[i]
          return (
            <div
              key={title}
              className="relative rounded-md border border-border bg-card p-4 shadow-sm"
            >
              <Icon className="mb-4 size-7 text-primary" />
              <h3 className="text-body font-bold">{title}</h3>
              <p className="mt-2 text-caption leading-6 text-muted-foreground">
                {body}
              </p>
              {i < 2 && (
                <ArrowLeft
                  aria-hidden
                  className="absolute -end-3 top-6 z-10 hidden size-5 text-primary ltr:rotate-180 sm:block"
                />
              )}
            </div>
          )
        })}
      </div>
      <p className="mt-4 text-caption leading-6 text-muted-foreground">
        {electrical
          ? 'مخطط مفاهيمي، وليس رسم توصيل. PE وN وCOM وDC− ليست أطرافاً قابلة للتبادل.'
          : 'رسم تعليمي مبسّط؛ التفاصيل والإجراءات تختلف حسب نظام المصعد.'}
      </p>
    </figure>
  )
}

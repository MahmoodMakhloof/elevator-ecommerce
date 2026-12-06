'use client'
import { useState } from 'react'
import { ClipboardCheck, Printer } from 'lucide-react'
const ITEMS = [
  'تسجيل الطراز والعطل وحالة الركاب',
  'مراجعة دليل المصنع والمخطط المناسبين',
  'تأمين الموقع والطاقة قبل التدخل',
  'توثيق السبب والقياسات والإجراء',
  'إتمام اختبارات إعادة الخدمة المطلوبة وتسجيلها',
]
export function GuideChecklist() {
  const [checked, setChecked] = useState<number[]>([])
  return (
    <section className="rounded-2xl border border-border bg-card p-5 print:hidden">
      <div className="mb-3 flex items-center gap-2 font-bold">
        <ClipboardCheck className="size-5 text-primary" />
        تذكير للفني
      </div>
      <p className="mb-4 text-xs leading-6 text-muted-foreground">
        قائمة تنظيمية لهذه الجلسة فقط. لا تحل محل تصريح العمل أو اختبار السلامة.
      </p>
      <div className="space-y-3">
        {ITEMS.map((label, i) => (
          <label
            key={label}
            className="flex cursor-pointer items-start gap-2 text-sm leading-6"
          >
            <input
              type="checkbox"
              checked={checked.includes(i)}
              onChange={(e) =>
                setChecked(
                  e.target.checked
                    ? [...checked, i]
                    : checked.filter((x) => x !== i),
                )
              }
              className="mt-1 size-4 shrink-0 accent-primary"
            />
            {label}
          </label>
        ))}
      </div>
      <p aria-live="polite" className="mt-4 text-xs text-muted-foreground">
        {checked.length.toLocaleString('ar-EG-u-nu-latn')} من 5 بنود تمت مراجعتها
      </p>
      <button
        onClick={() => window.print()}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm hover:bg-muted"
      >
        <Printer className="size-4" />
        طباعة الدليل
      </button>
    </section>
  )
}

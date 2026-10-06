'use client'
import { useState } from 'react'
import { ClipboardCheck, Printer } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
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
    <Card className="p-5 print:hidden">
      <h2 className="mb-3 flex items-center gap-2 text-body font-bold">
        <ClipboardCheck className="size-5 text-primary" />
        تذكير للفني
      </h2>
      <p className="mb-4 text-caption leading-6 text-muted-foreground">
        قائمة تنظيمية لهذه الجلسة فقط. لا تحل محل تصريح العمل أو اختبار السلامة.
      </p>
      <div className="space-y-1">
        {ITEMS.map((label, i) => (
          <label
            key={label}
            className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-small leading-6"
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
              className="mt-1 size-5 shrink-0 accent-primary"
            />
            {label}
          </label>
        ))}
      </div>
      <p aria-live="polite" className="mt-3 text-caption text-muted-foreground">
        {checked.length.toLocaleString('ar-EG')} من ٥ بنود تمت مراجعتها
      </p>
      <Button
        type="button"
        variant="outline"
        size="touch"
        onClick={() => window.print()}
        className="mt-4 w-full"
      >
        <Printer />
        طباعة الدليل
      </Button>
    </Card>
  )
}

'use client'

import { useState } from 'react'
import { Check, ShieldAlert } from 'lucide-react'
import { VALUE_SOURCES, type LessonValue } from '@/content/guides/lesson-types'
import { cn } from '@/lib/utils'

/** The order of checks, ticked while working, and the few numbers worth knowing with the reason behind each. */
export function Checks({ steps, values, safety }: { steps: string[]; values?: LessonValue[]; safety: string[] }) {
  const [done, setDone] = useState<ReadonlySet<number>>(new Set())
  const toggle = (i: number) =>
    setDone((was) => {
      const next = new Set(was)
      if (!next.delete(i)) next.add(i)
      return next
    })
  return (
    <div className="space-y-6">
      {safety.length > 0 && (
        <details className="group rounded-xl bg-warning-soft px-4 py-3">
          <summary className="focus-ring flex cursor-pointer list-none items-start gap-3 rounded-md font-bold leading-7 [&::-webkit-details-marker]:hidden">
            <ShieldAlert className="mt-1 size-5 shrink-0 text-warning" aria-hidden />
            <span>
              اعزل الكهرباء وتأكد من غياب الجهد قبل أي فك.
              <span className="ms-2 text-sm font-semibold text-primary underline underline-offset-4 group-open:hidden">التفاصيل</span>
            </span>
          </summary>
          <ul className="mt-2 list-disc space-y-2 ps-12 text-sm leading-7">
            {safety.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </details>
      )}
      <section aria-label="ترتيب الفحص">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-bold">ترتيب الفحص</h3>
          <span className="text-sm tabular-nums text-muted-foreground" aria-live="polite">
            {done.size} من {steps.length}
          </span>
        </div>
        <ol className="mt-3 divide-y divide-divider rounded-xl border border-border bg-card">
          {steps.map((s, i) => {
            const on = done.has(i)
            return (
              <li key={s}>
                <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(i)} className="focus-ring flex min-h-14 w-full items-start gap-3 px-4 py-3 text-start hover:bg-surface">
                  <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums', on ? 'bg-primary text-primary-foreground' : 'bg-surface')}>{on ? <Check className="size-4" aria-hidden /> : i + 1}</span>
                  <span className={cn('min-w-0 flex-1 leading-7', on && 'text-muted-foreground')}>{s}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </section>
      {!!values?.length && (
        <section aria-label="أرقام تعرف سببها">
          <h3 className="font-bold">أرقام تعرف سببها</h3>
          <ul className="mt-3 divide-y divide-divider rounded-xl border border-border bg-card">
            {values.map((v) => (
              <li key={v.nameAr} className="px-4 py-3">
                <p className="text-sm text-muted-foreground">{v.nameAr}</p>
                <p className="font-bold leading-7">{v.valueAr}</p>
                <p className="text-sm leading-6">
                  {v.whyAr}{' '}
                  <a href={VALUE_SOURCES[v.source].url} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline underline-offset-4">
                    {VALUE_SOURCES[v.source].title}
                  </a>
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">قيم الضبط الخاصة بجهازك من دليل المصنع.</p>
        </section>
      )}
    </div>
  )
}

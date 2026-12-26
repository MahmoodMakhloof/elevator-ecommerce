'use client'

import { useState } from 'react'
import { ChevronDown, Eye } from 'lucide-react'
import type { LessonFault } from '@/content/guides/lesson-types'
import { cn } from '@/lib/utils'
import { BuyParts } from '../parts/BuyParts'
import type { Stage } from '../stage/useStage'

const ROWS = [
  ['whyAr', 'لماذا يحدث؟'],
  ['proveAr', 'كيف تتأكد؟'],
  ['fixAr', 'ماذا تفعل؟'],
] as const

/** A fault as a chain of reasons, then the parts that mend it. Opening one shows it happening on the model. */
export function Faults({ faults, stage }: { faults: LessonFault[]; stage: Stage }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <div>
      <p className="text-sm leading-6 text-muted-foreground">اختر ما تراه أمامك. المجسم يعرض العطل أو الجزء المسؤول عنه.</p>
      <ul className="mt-3 space-y-3">
        {faults.map((f, i) => {
          const on = open === i
          return (
            <li key={f.seeAr} className={cn('overflow-hidden rounded-xl border bg-card', on ? 'border-primary' : 'border-border')}>
              <h3>
                <button
                  type="button"
                  aria-expanded={on}
                  onClick={() => {
                    setOpen(on ? null : i)
                    if (!on) stage.show(f.show)
                  }}
                  className="focus-ring flex min-h-14 w-full items-center gap-3 px-4 py-3 text-start hover:bg-surface"
                >
                  <span className="min-w-0 flex-1 font-bold leading-6">{f.seeAr}</span>
                  <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform', on && 'rotate-180')} aria-hidden />
                </button>
              </h3>
              <div hidden={!on} className="px-4 pb-4">
                <dl className="space-y-3">
                  {ROWS.map(([k, label]) => (
                    <div key={k}>
                      <dt className="text-sm font-bold text-primary">{label}</dt>
                      <dd className="mt-1 leading-7">{f[k]}</dd>
                    </div>
                  ))}
                </dl>
                {f.show && (
                  <button type="button" onClick={() => stage.show(f.show)} className="focus-ring mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface">
                    <Eye className="size-5 text-primary" aria-hidden />
                    {f.show.clip ? 'أعد مشاهدة ما يحدث' : 'أظهر الجزء على المجسم'}
                  </button>
                )}
                <BuyParts wants={f.buy} className="mt-5 border-t border-divider pt-4" />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

'use client'

import { useState } from 'react'
import { ClipboardCheck, Printer } from 'lucide-react'
import { VISIT_CHECKLIST } from '@/content/guides/tech'

/** The maintenance visit, place by place (packages/guides/tech.ts). Ticks live on this page only; it prints as a sheet. */
export function VisitChecklist() {
  const [done, setDone] = useState<ReadonlySet<string>>(new Set())
  const toggle = (id: string) =>
    setDone((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })
  return (
    <section id="visit" aria-labelledby="visit-title" className="scroll-mt-28">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="visit-title" className="flex items-center gap-2 text-xl font-bold">
          <ClipboardCheck className="size-5 text-primary" />
          قائمة الزيارة
        </h2>
        <button
          type="button"
          onClick={() => window.print()}
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-accent print:hidden"
        >
          <Printer className="size-4" />
          اطبع القائمة
        </button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground print:hidden">علّم على كل بند أثناء العمل. العلامات تُمسح عند إغلاق الصفحة.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {VISIT_CHECKLIST.map((g) => (
          <fieldset key={g.key} className="break-inside-avoid rounded-2xl border border-border bg-card p-4">
            <legend className="sr-only">{g.titleAr}</legend>
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h3 className="font-bold">
                {g.titleAr}
                <span className="ms-2 text-xs font-normal text-muted-foreground">{g.whereAr}</span>
              </h3>
              <span className="text-xs tabular-nums text-muted-foreground print:hidden">
                {g.items.filter((_, i) => done.has(`${g.key}:${i}`)).length} من {g.items.length}
              </span>
            </div>
            {g.items.map((label, i) => {
              const id = `${g.key}:${i}`
              return (
                <label key={id} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-1 py-2 text-sm leading-7 hover:bg-accent">
                  <input type="checkbox" checked={done.has(id)} onChange={() => toggle(id)} className="mt-1 size-5 shrink-0 accent-primary" />
                  <span className={done.has(id) ? 'text-muted-foreground' : undefined}>{label}</span>
                </label>
              )
            })}
          </fieldset>
        ))}
      </div>
    </section>
  )
}

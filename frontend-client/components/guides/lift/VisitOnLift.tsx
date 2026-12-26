'use client'

import { useState } from 'react'
import { ArrowLeft, Check, ChevronDown, Eye, Printer } from 'lucide-react'
import { ELEVATOR_MODEL } from '@/content/guides/lessons/elevator'
import { VISIT_PLACES } from '@/content/guides/places'
import { VISIT_CHECKLIST } from '@/content/guides/tech'
import type { GuideView } from '@/content/guides/views'
import { cn } from '@/lib/utils'
import { STAGE_VARS } from '../lesson/LessonView'
import { StageFrame } from '../stage/StageFrame'
import { useStage } from '../stage/useStage'
import { LIFT_ASPECT } from './aspect'

const TOTAL = VISIT_CHECKLIST.reduce((n, g) => n + g.items.length, 0)

/** The maintenance visit, place by place: opening a place takes the lift there. Ticks live on this page; it prints as a sheet. */
export function VisitOnLift({ view }: { view: GuideView }) {
  const stage = useStage(ELEVATOR_MODEL, view.v, { focus: true })
  const [open, setOpen] = useState(0)
  const [done, setDone] = useState<ReadonlySet<string>>(new Set())
  const toggle = (id: string) =>
    setDone((was) => {
      const next = new Set(was)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const go = (i: number) => {
    setOpen(i)
    const where = VISIT_CHECKLIST[i] && VISIT_PLACES[VISIT_CHECKLIST[i].key]
    if (where) stage.visit(where.place)
    else stage.reset()
  }
  return (
    <div style={STAGE_VARS} className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-8">
      <div className="sticky top-[var(--header-h)] z-20 -mx-5 lg:top-24 lg:mx-0 print:hidden">
        <StageFrame stage={stage} view={view} pins={[]} aspect={LIFT_ASPECT} className="h-[var(--stage-h)] border-b border-border lg:h-[min(70vh,640px)] lg:rounded-xl lg:border" />
      </div>
      <div className="min-w-0 pt-4 lg:pt-0">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold tabular-nums text-muted-foreground" aria-live="polite">
            {done.size} من {TOTAL} بندًا
          </p>
          <button type="button" onClick={() => window.print()} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface print:hidden">
            <Printer className="size-4" aria-hidden />
            اطبع
          </button>
        </div>
        <span aria-hidden className="mt-2 block h-1 overflow-hidden rounded-full bg-surface print:hidden">
          <span className="block h-full rounded-full bg-success transition-[width]" style={{ width: `${(done.size / TOTAL) * 100}%` }} />
        </span>
        <ol className="mt-4 space-y-3">
          {VISIT_CHECKLIST.map((g, i) => {
            const on = open === i
            const n = g.items.filter((_, k) => done.has(`${g.key}:${k}`)).length
            const full = n === g.items.length
            const nodes = VISIT_PLACES[g.key]?.nodes
            return (
              <li key={g.key} className={cn('break-inside-avoid overflow-hidden rounded-xl border bg-card', on ? 'border-primary' : 'border-border')}>
                <h2>
                  <button type="button" aria-expanded={on} onClick={() => (on ? setOpen(-1) : go(i))} className="focus-ring flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start hover:bg-surface">
                    <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums', full ? 'bg-success text-success-foreground' : on ? 'bg-primary text-primary-foreground' : 'bg-surface')}>{full ? <Check className="size-4" aria-hidden /> : i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold leading-6">{g.titleAr}</span>
                      <span className="block text-sm text-muted-foreground">{g.whereAr}</span>
                    </span>
                    <span className="text-sm tabular-nums text-muted-foreground print:hidden">
                      {n} / {g.items.length}
                    </span>
                    <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform print:hidden', on && 'rotate-180')} aria-hidden />
                  </button>
                </h2>
                <div hidden={!on} className="px-2 pb-3 print:block">
                  <ul>
                    {g.items.map((label, k) => {
                      const id = `${g.key}:${k}`
                      const node = nodes?.[k]
                      return (
                        <li key={id} className="flex items-start gap-1">
                          <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-lg px-2 py-2 leading-7 hover:bg-surface">
                            <input type="checkbox" checked={done.has(id)} onChange={() => toggle(id)} className="mt-1 size-5 shrink-0 accent-primary" />
                            <span className={done.has(id) ? 'text-muted-foreground' : undefined}>{label}</span>
                          </label>
                          {node && (
                            <button type="button" aria-label={`أظهر على المصعد: ${label}`} title="أظهر على المصعد" onClick={() => stage.show({ piece: node })} className="focus-ring grid size-11 shrink-0 place-items-center rounded-lg text-primary hover:bg-accent print:hidden">
                              <Eye className="size-5" aria-hidden />
                            </button>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                  {i < VISIT_CHECKLIST.length - 1 && (
                    <button type="button" onClick={() => go(i + 1)} className="focus-ring mx-2 mt-2 inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-primary print:hidden">
                      التالي: {VISIT_CHECKLIST[i + 1].titleAr}
                      <ArrowLeft className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}

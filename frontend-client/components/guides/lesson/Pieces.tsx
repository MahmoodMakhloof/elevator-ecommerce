'use client'

import { ChevronDown } from 'lucide-react'
import type { ModelItem } from '@/content/guides/lesson-types'
import { cn } from '@/lib/utils'
import type { Stage } from '../stage/useStage'

/** The numbered pieces: tapping one lights it up on the model and opens what it does and what to check on it. */
export function Pieces({ items, stage }: { items: ModelItem[]; stage: Stage }) {
  return (
    <ol className="divide-y divide-divider rounded-xl border border-border bg-card">
      {items.map((it, i) => {
        const on = stage.picked === it.key
        return (
          <li key={it.key}>
            <button type="button" aria-expanded={on} onClick={() => stage.pick(it.key)} className={cn('focus-ring flex min-h-14 w-full items-center gap-3 px-4 py-2 text-start transition-colors', on ? 'bg-accent' : 'hover:bg-surface')}>
              <span className={cn('grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums', on ? 'bg-primary text-primary-foreground' : 'bg-surface')}>{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-bold leading-6">{it.nameAr}</span>
                  {it.tradeAr && <span className="text-sm text-muted-foreground">({it.tradeAr})</span>}
                </span>
                {!on && <span className="line-clamp-1 text-sm text-muted-foreground">{it.roleAr}</span>}
              </span>
              <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform', on && 'rotate-180')} aria-hidden />
            </button>
            {/* In the page for search engines and readers without scripts; folded until chosen. */}
            <div hidden={!on} className="space-y-2 bg-accent px-4 pb-4 ps-14 leading-7">
              <p>{it.roleAr}</p>
              {it.checkAr && (
                <p>
                  <strong className="font-bold text-primary">افحص: </strong>
                  {it.checkAr}
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                <bdi>{it.nameEn}</bdi>
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

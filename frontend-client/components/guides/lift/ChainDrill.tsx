'use client'

import { useState } from 'react'
import { Check, RotateCcw, Zap } from 'lucide-react'
import { CHAIN_GROUPS, CHAIN_LAMPS, SAFETY_CHAIN, fewestMeasures, lampsFor, liveAfter, suspects } from '@/content/guides/chain'
import { cn } from '@/lib/utils'
import type { Stage } from '../stage/useStage'

/** The first fault is the same for everyone (the page is drawn on the server); the next ones are random. */
const FIRST = 5

/** Somewhere on the lift one contact is open. Read the lamps, measure, name it. */
export function ChainDrill({ stage }: { stage: Stage }) {
  const [open, setOpen] = useState(FIRST)
  const [measured, setMeasured] = useState<number[]>([])
  const [guess, setGuess] = useState<number | null>(null)
  const lamps = lampsFor(open)
  const group = SAFETY_CHAIN[open].group
  const rows = suspects(open)
  const found = guess === open
  const fewest = fewestMeasures(rows.length)
  const again = () => {
    // Another point, never the same one twice running.
    setOpen((o) => (o + 1 + Math.floor(Math.random() * (SAFETY_CHAIN.length - 1))) % SAFETY_CHAIN.length)
    setMeasured([])
    setGuess(null)
    stage.reset()
  }
  const point = (i: number) => stage.picked !== SAFETY_CHAIN[i].node && stage.pick(SAFETY_CHAIN[i].node)
  return (
    <div>
      <p className="text-lg font-bold leading-8">المصعد واقف: نقطة واحدة مفتوحة. اعثر عليها بأقل عدد قياسات.</p>
      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="لمبات الكارت">
        {CHAIN_GROUPS.map((g) => (
          <div key={g} className={cn('rounded-xl border p-3 text-center', lamps[g] ? 'border-success bg-success-soft' : 'border-border bg-card')}>
            <span aria-hidden className={cn('mx-auto block size-4 rounded-full', lamps[g] ? 'bg-success' : 'bg-border-strong')} />
            <span className="mt-2 block text-sm font-bold">{CHAIN_LAMPS[g].nameAr}</span>
            <span className="block text-xs text-muted-foreground">{lamps[g] ? 'مضيئة' : 'مطفأة'}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 leading-7">
        أول لمبة مطفأة: <strong className="font-bold">{CHAIN_LAMPS[group].nameAr}</strong>. إذن العطل في واحدة من هذه، والباقي بريء. «قِس» يقيس الجهد بعد النقطة، و«هي» تختارها.
      </p>
      <ol className="mt-3 divide-y divide-divider rounded-xl border border-border bg-card">
        {rows.map((i) => {
          const p = SAFETY_CHAIN[i]
          const read = measured.includes(i)
          const live = liveAfter(open, i)
          const wrong = guess === i && !found
          return (
            <li key={p.node} className={cn('px-3 py-1', found && i === open && 'bg-success-soft')}>
              <div className="flex min-h-14 items-center gap-2">
                <button type="button" onClick={() => point(i)} className="focus-ring min-w-0 flex-1 rounded-md px-1 py-1 text-start">
                  <span className="block font-bold leading-6">{p.nameAr}</span>
                  <span className="block text-sm text-muted-foreground">{p.whereAr}</span>
                </button>
                {read ? (
                  <span dir="ltr" aria-label={live ? 'يوجد جهد بعدها' : 'لا يوجد جهد بعدها'} className={cn('grid min-h-11 w-20 shrink-0 place-items-center rounded-lg text-sm font-bold tabular-nums', live ? 'bg-success-soft text-success' : 'bg-surface text-muted-foreground')}>
                    {live ? '110 V' : '0 V'}
                  </span>
                ) : (
                  !found && (
                    <button
                      type="button"
                      aria-label={`قِس بعد ${p.nameAr}`}
                      onClick={() => {
                        setMeasured((m) => [...m, i])
                        point(i)
                      }}
                      className="focus-ring inline-flex min-h-11 w-20 shrink-0 items-center justify-center gap-1 rounded-lg border border-border text-sm font-semibold hover:bg-surface"
                    >
                      <Zap className="size-4 text-primary" aria-hidden />
                      قِس
                    </button>
                  )
                )}
                {!found && (
                  <button type="button" aria-label={`${p.nameAr} هي المفتوحة`} onClick={() => setGuess(i)} className="focus-ring min-h-11 shrink-0 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-accent">
                    هي
                  </button>
                )}
              </div>
              {wrong && (
                <p aria-live="polite" className="px-1 pb-2 text-sm leading-6 text-destructive">
                  {read && live ? 'الجهد يصل بعدها، فهي موصلة.' : read ? 'لا جهد بعدها، لكن ربما انقطع قبلها. قِس بعد النقطة السابقة.' : 'قِس قبل أن تحكم: هل يصل الجهد بعدها؟'}
                </p>
              )}
            </li>
          )
        })}
      </ol>
      {found && (
        <div aria-live="polite" className="mt-4 rounded-xl bg-accent p-4">
          <p className="flex items-center gap-2 font-bold">
            <Check className="size-5 text-success" aria-hidden />
            وجدتها بعد {measured.length} {measured.length === 1 ? 'قياس' : 'قياسات'}
          </p>
          <p className="mt-2 leading-7">
            {SAFETY_CHAIN[open].nameAr}: {SAFETY_CHAIN[open].opensAr}{' '}
            {rows.length > 3 && (measured.length <= fewest ? 'هذا أقل عدد مضمون.' : `القياس من المنتصف كل مرة يكفيه ${fewest} قياسات.`)}
          </p>
          <button type="button" onClick={again} className="focus-ring mt-3 inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-5 font-bold text-primary-foreground hover:bg-primary-hover">
            <RotateCcw className="size-5" aria-hidden />
            عطل آخر
          </button>
        </div>
      )}
    </div>
  )
}

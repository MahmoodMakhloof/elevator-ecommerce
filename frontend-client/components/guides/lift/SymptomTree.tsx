'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, RotateCcw, TriangleAlert, Undo2 } from 'lucide-react'
import { ELEVATOR_MODEL } from '@/content/guides/lessons/elevator'
import type { SymptomTree as Tree, TreeEnd, TreeStep } from '@/content/guides/trees'
import type { GuideView } from '@/content/guides/views'
import { cn } from '@/lib/utils'
import { guideHref } from '../href'
import { BuyParts } from '../parts/BuyParts'
import { StageFrame } from '../stage/StageFrame'
import { useStage } from '../stage/useStage'
import { LIFT_ASPECT } from './aspect'

/** Low enough on a phone for the question and its two answers to fit under it. */
const STAGE_VARS = { '--stage-h': 'min(62vw, 32svh)' } as React.CSSProperties

/** From a complaint to its cause: one question at a time, with the place it is about lit up on the lift. */
export function SymptomTree({ tree, view, names }: { tree: Tree; view: GuideView; /** Short names of the guides it leads to. */ names: Record<string, string> }) {
  const stage = useStage(ELEVATOR_MODEL, view.v, { focus: true })
  const [trail, setTrail] = useState<{ id: string; yes: boolean }[]>([])
  const byId = useMemo(() => new Map<string, TreeStep | TreeEnd>([...tree.steps, ...tree.ends].map((x) => [x.id, x])), [tree])
  const last = trail.at(-1)
  const here = last ? byId.get((byId.get(last.id) as TreeStep)[last.yes ? 'yes' : 'no'])! : byId.get(tree.start)!
  const step = 'askAr' in here ? here : null
  const end = step ? null : (here as TreeEnd)

  // The lift follows the question; the first one waits for the reader, so the whole lift is seen first.
  const { visit } = stage
  const at = trail.length ? here.id : null
  useEffect(() => {
    if (at === null) return
    const x = byId.get(at)!
    visit(x.place ?? null, x.nodes ?? null)
    // Only a new question moves the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at])
  const answer = (yes: boolean) => setTrail((t) => [...t, { id: here.id, yes }])
  const restart = () => {
    setTrail([])
    stage.reset()
  }

  return (
    <div style={STAGE_VARS} className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
      <div className="sticky top-[var(--header-h)] z-20 -mx-5 lg:top-24 lg:mx-0">
        <StageFrame stage={stage} view={view} pins={[]} aspect={LIFT_ASPECT} className="h-[var(--stage-h)] border-b border-border lg:h-[min(70vh,640px)] lg:rounded-xl lg:border" />
      </div>
      <div className="min-w-0 pt-5 lg:pt-0">
        <section aria-labelledby="tree-title" className="rounded-xl border border-border bg-card p-4 shadow-1 sm:p-5">
          <h2 id="tree-title" className="sr-only">
            التشخيص خطوة بخطوة
          </h2>
          <div aria-live="polite">
            {step ? (
              <>
                <p className="text-sm font-semibold text-primary">سؤال {trail.length + 1}</p>
                <p className="mt-1 text-xl font-bold leading-8">{step.askAr}</p>
                <p className="mt-3 leading-7">{step.howAr}</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  <strong className="font-bold">لماذا نسأل؟ </strong>
                  {step.whyAr}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {([['نعم', true], ['لا', false]] as const).map(([label, yes]) => (
                    <button key={label} type="button" onClick={() => answer(yes)} className="focus-ring min-h-14 rounded-xl border border-border bg-card text-lg font-bold transition-colors hover:border-primary hover:bg-accent">
                      {label}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className={cn(end!.stop && 'rounded-lg bg-destructive-soft p-4')}>
                <p className={cn('flex items-center gap-2 text-sm font-semibold', end!.stop ? 'text-destructive' : 'text-primary')}>
                  {end!.stop && <TriangleAlert className="size-5" aria-hidden />}
                  {end!.stop ? 'توقف هنا أولًا' : 'وصلت إلى المنطقة'}
                </p>
                <p className="mt-1 text-xl font-bold leading-8">{end!.titleAr}</p>
                <p className="mt-2 leading-7">{end!.textAr}</p>
                {(end!.slug || end!.to) && (
                  // The cause is known: straight to the part's faults.
                  <Link href={end!.to ? `/${end!.to}` : `${guideHref(end!.slug!)}#faults`} className="focus-ring mt-4 inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-5 font-bold text-primary-foreground hover:bg-primary-hover">
                    {end!.to ? 'ابحث عن الكود' : `افتح دليل ${names[end!.slug!] ?? ''}`}
                    <ArrowLeft className="size-5" aria-hidden />
                  </Link>
                )}
                <BuyParts key={end!.id} wants={end!.buy} className="mt-5 border-t border-divider pt-4" />
              </div>
            )}
          </div>
          {trail.length > 0 && (
            <div className="mt-4 flex gap-2 border-t border-divider pt-3">
              <button type="button" onClick={() => setTrail((t) => t.slice(0, -1))} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-surface">
                <Undo2 className="size-5 rtl:-scale-x-100" aria-hidden />
                السؤال السابق
              </button>
              <button type="button" onClick={restart} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-surface">
                <RotateCcw className="size-5" aria-hidden />
                من البداية
              </button>
            </div>
          )}
        </section>
        {trail.length > 0 && (
          <ol className="mt-4 space-y-2" aria-label="إجاباتك">
            {trail.map((t, i) => (
              <li key={t.id} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted-foreground">{(byId.get(t.id) as TreeStep).askAr}</span>
                <button type="button" onClick={() => setTrail((x) => x.slice(0, i))} className="focus-ring shrink-0 rounded px-2 py-1 font-bold text-primary hover:bg-accent">
                  {t.yes ? 'نعم' : 'لا'}
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}

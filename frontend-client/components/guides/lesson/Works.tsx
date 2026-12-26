'use client'

import { useEffect, useRef } from 'react'
import { Lightbulb, Play } from 'lucide-react'
import type { GuideLesson } from '@/content/guides/lesson-types'
import { cn } from '@/lib/utils'
import type { Stage } from '../stage/useStage'

/** The idea, something familiar that works the same way, then the movement one caption at a time. */
export function Works({ lesson, stage }: { lesson: Pick<GuideLesson, 'ideaAr' | 'likeAr' | 'model'>; stage: Stage }) {
  const motion = lesson.model.motion
  const running = stage.run && stage.run.clip === motion?.clip ? stage.run : null
  const bar = useRef<HTMLSpanElement>(null)
  const { onTime } = stage
  const seconds = motion?.seconds ?? 1
  const idle = !running
  // The bar runs with the clip's own clock, not with React.
  useEffect(() => {
    const set = (t: number) => bar.current?.style.setProperty('transform', `scaleX(${Math.min(1, t / seconds)})`)
    if (idle) set(0)
    return onTime(set)
  }, [seconds, idle, onTime])
  return (
    <div className="space-y-5">
      <p className="text-lg leading-8">{lesson.ideaAr}</p>
      <p className="flex items-start gap-3 rounded-xl bg-accent px-4 py-3 leading-7">
        <Lightbulb className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
        <span>
          <strong className="font-bold">للتقريب: </strong>
          {lesson.likeAr}
        </span>
      </p>
      {motion ? (
        <section aria-label="خطوات العمل">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-bold">خطوة بخطوة</h3>
            <button type="button" onClick={() => stage.play()} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-primary hover:bg-accent">
              <Play className="size-4 rtl:-scale-x-100" aria-hidden />
              {motion.labelAr}
            </button>
          </div>
          <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-surface">
            <span ref={bar} className="block h-full origin-right rounded-full bg-primary" style={{ transform: 'scaleX(0)' }} />
          </span>
          <ol className="mt-3">
            {motion.steps.map((s, i) => {
              const on = running?.step === i
              const past = !!running && running.step > i
              return (
                <li key={s.t} className="relative flex gap-3">
                  {i < motion.steps.length - 1 && <span aria-hidden className={cn('absolute start-3.5 top-9 bottom-0 w-px', past ? 'bg-primary' : 'bg-border')} />}
                  <span aria-hidden className={cn('relative mt-2 grid size-7 shrink-0 place-items-center rounded-full border text-sm font-bold tabular-nums transition-colors', on || past ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card')}>
                    {i + 1}
                  </span>
                  <button type="button" aria-pressed={on} onClick={() => stage.goStep(i)} className={cn('focus-ring mb-2 min-w-0 flex-1 rounded-lg px-3 py-2 text-start transition-colors', on ? 'bg-accent' : 'hover:bg-surface')}>
                    <span className="block font-bold leading-6">{s.titleAr}</span>
                    <span className="mt-1 block leading-7 text-muted-foreground">{s.textAr}</span>
                  </button>
                </li>
              )
            })}
          </ol>
          {motion.noteAr && <p className="text-sm text-muted-foreground">{motion.noteAr}</p>}
        </section>
      ) : (
        <p className="text-sm leading-6 text-muted-foreground">اضغط على أي رقم في المجسم لتعرف الجزء ووظيفته.</p>
      )}
    </div>
  )
}

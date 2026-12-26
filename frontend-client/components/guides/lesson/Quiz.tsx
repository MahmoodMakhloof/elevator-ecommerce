'use client'

import { useState } from 'react'
import { Check, Eye, RotateCcw, X } from 'lucide-react'
import type { LessonQuestion } from '@/content/guides/lesson-types'
import { cn } from '@/lib/utils'
import type { Stage } from '../stage/useStage'

/** A few «what if» questions. The answer explains itself, and the model shows it. */
export function Quiz({ questions, stage }: { questions: LessonQuestion[]; stage: Stage }) {
  const [given, setGiven] = useState<Record<number, number>>({})
  const answered = Object.keys(given).length
  const right = questions.filter((q, i) => given[i] === q.answer).length
  return (
    <div>
      <p className="text-sm leading-6 text-muted-foreground">فكّر في السبب قبل أن تختار. الإجابة تشرح لماذا، ثم تظهر على المجسم.</p>
      <ol className="mt-3 space-y-4">
        {questions.map((q, i) => {
          const mine = given[i]
          const done = mine !== undefined
          return (
            <li key={q.askAr} className="rounded-xl border border-border bg-card p-4">
              <h3 className="font-bold leading-7">
                <span className="me-2 tabular-nums text-primary">{i + 1}.</span>
                {q.askAr}
              </h3>
              <div role="group" aria-label={q.askAr} className="mt-3 space-y-2">
                {q.options.map((o, k) => {
                  const good = done && k === q.answer
                  const bad = done && k === mine && !good
                  return (
                    <button
                      key={o}
                      type="button"
                      aria-pressed={mine === k}
                      disabled={done}
                      onClick={() => {
                        setGiven((g) => ({ ...g, [i]: k }))
                        stage.show(q.show)
                      }}
                      className={cn(
                        'focus-ring flex min-h-12 w-full items-center gap-3 rounded-lg border px-4 py-2 text-start leading-6 transition-colors',
                        good ? 'border-success bg-success-soft font-bold' : bad ? 'border-destructive bg-destructive-soft' : 'border-border',
                        !done && 'hover:border-primary hover:bg-accent',
                        done && !good && !bad && 'text-muted-foreground',
                      )}
                    >
                      <span className="min-w-0 flex-1">{o}</span>
                      {good && <Check className="size-5 shrink-0 text-success" aria-label="الإجابة الصحيحة" />}
                      {bad && <X className="size-5 shrink-0 text-destructive" aria-label="إجابتك" />}
                    </button>
                  )
                })}
              </div>
              <div hidden={!done} aria-live="polite" className="mt-3">
                <p className="leading-7">
                  <strong className="font-bold">{mine === q.answer ? 'صحيح. ' : 'السبب: '}</strong>
                  {q.whyAr}
                </p>
                {q.show && (
                  <button type="button" onClick={() => stage.show(q.show)} className="focus-ring mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary">
                    <Eye className="size-5" aria-hidden />
                    شاهدها على المجسم
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {answered === questions.length && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-accent px-4 py-3">
          <p className="font-bold tabular-nums">
            {right} من {questions.length} صحيحة
          </p>
          <button type="button" onClick={() => setGiven({})} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-card">
            <RotateCcw className="size-4" aria-hidden />
            أعد المحاولة
          </button>
        </div>
      )}
    </div>
  )
}

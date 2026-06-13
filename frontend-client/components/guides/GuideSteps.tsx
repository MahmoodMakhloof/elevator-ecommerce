import type { GuideStep } from '@/content/guides/types'
import { STEP_TITLES_AR } from '@/content/guides/types'

export function GuideSteps({ steps }: { steps: GuideStep[] }) {
  return (
    <ol dir="rtl" className="space-y-6">
      {steps.map((step, i) => (
        <li key={step.key} className="rounded-xl border border-border bg-card p-5">
          <h3 className="mb-3 flex items-center gap-3 text-lg font-bold">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
              {i + 1}
            </span>
            {step.titleAr ?? STEP_TITLES_AR[step.key]}
          </h3>
          {step.body?.map((p, j) => (
            <p key={j} className="mb-2 leading-8 text-muted-foreground">{p}</p>
          ))}
          {step.list && (
            <>
              {step.list.intro && <p className="mb-2 leading-8 text-muted-foreground">{step.list.intro}</p>}
              {step.list.ordered ? (
                <ol className="list-decimal space-y-1 pr-6 leading-8 text-muted-foreground">
                  {step.list.items.map((it, k) => <li key={k}>{it}</li>)}
                </ol>
              ) : (
                <ul className="list-disc space-y-1 pr-6 leading-8 text-muted-foreground">
                  {step.list.items.map((it, k) => <li key={k}>{it}</li>)}
                </ul>
              )}
            </>
          )}
        </li>
      ))}
    </ol>
  )
}

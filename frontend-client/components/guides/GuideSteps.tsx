import type { GuideStep } from '@/content/guides/types'
import { STEP_TITLES_AR } from '@/content/guides/types'
import { toArabicDigits } from '@/lib/utils'

export function GuideSteps({ steps }: { steps: GuideStep[] }) {
  return (
    <ol className="space-y-4 md:space-y-6">
      {steps.map((step, i) => (
        <li
          key={step.key}
          id={`step-${step.key}`}
          className="scroll-mt-[calc(var(--header-h)+1.5rem)] rounded-md border border-border bg-card p-5 shadow-sm md:p-6"
        >
          <h3 className="mb-3 flex items-center gap-3 text-h3 text-foreground">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-body font-bold text-primary">
              {toArabicDigits(i + 1)}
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
                <ol className="list-decimal space-y-1 ps-6 leading-8 text-muted-foreground">
                  {step.list.items.map((it, k) => <li key={k}>{it}</li>)}
                </ol>
              ) : (
                <ul className="list-disc space-y-1 ps-6 leading-8 text-muted-foreground">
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

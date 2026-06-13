import { Search, Crosshair, Lightbulb, Wrench, CheckCircle2, ChevronLeft } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { GuideStep, StepKey } from '@/content/guides/types'
import { STEP_TITLES_AR } from '@/content/guides/types'
import { toArabicDigits } from '@/lib/utils'

const STEP_ICONS: Record<StepKey, LucideIcon> = {
  identify: Search,
  isolate: Crosshair,
  cause: Lightbulb,
  repair: Wrench,
  follow_up: CheckCircle2,
}

function snippet(step: GuideStep): string {
  const text = step.body?.[0] ?? step.list?.intro ?? step.list?.items?.[0] ?? ''
  return text.length > 96 ? `${text.slice(0, 94)}…` : text
}

/**
 * Visual map of the guide's diagnostic flow (the 5-step method, or fewer for
 * reference content). Horizontal connected nodes on desktop, vertical on mobile.
 * Each node links to its detailed section below.
 */
export function GuideFlowDiagram({
  steps,
  foundational,
}: {
  steps: GuideStep[]
  foundational?: boolean
}) {
  return (
    <figure
      dir="rtl"
      className="relative overflow-hidden rounded-2xl border border-border bg-ink p-5 text-ink-foreground shadow-sm md:p-7"
    >
      <div className="blueprint-grid pointer-events-none absolute inset-0" aria-hidden />
      <div
        className="pointer-events-none absolute -top-20 right-10 size-64 rounded-full bg-electric/15 blur-3xl"
        aria-hidden
      />
      <figcaption className="relative z-10 mb-5 flex items-center justify-center gap-2 text-sm font-semibold text-ink-foreground/70">
        <span className="h-px w-6 bg-ink-foreground/20" />
        {foundational ? 'مسار الشرح' : 'مسار التشخيص والإصلاح'}
        <span className="h-px w-6 bg-ink-foreground/20" />
      </figcaption>

      <ol className="relative z-10 flex flex-col gap-2 md:flex-row md:items-stretch md:gap-0">
        {steps.map((step, i) => {
          const Icon = STEP_ICONS[step.key] ?? Search
          return (
            <li key={step.key} className="flex flex-1 items-stretch">
              <a
                href={`#step-${step.key}`}
                className="group flex flex-1 flex-col rounded-xl border border-ink-foreground/10 bg-ink-foreground/5 p-3.5 transition-colors hover:border-electric/50 hover:bg-ink-foreground/10"
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-electric text-electric-foreground shadow-electric">
                    <Icon className="size-4" />
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wide text-ink-foreground/45">
                    خطوة {toArabicDigits(i + 1)}
                  </span>
                </div>
                <div className="text-sm font-bold leading-6">
                  {step.titleAr ?? STEP_TITLES_AR[step.key]}
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-ink-foreground/55">
                  {snippet(step)}
                </p>
              </a>
              {i < steps.length - 1 && (
                <div
                  className="hidden shrink-0 items-center px-0.5 text-ink-foreground/25 md:flex"
                  aria-hidden
                >
                  <ChevronLeft className="size-5" />
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </figure>
  )
}

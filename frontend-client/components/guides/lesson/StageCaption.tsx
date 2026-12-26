'use client'

import type { Stage } from '../stage/useStage'

/** In full screen the lists are out of sight: the piece in hand, or the moment of the movement. */
export function StageCaption({ stage, quiet }: { stage: Stage; /** Nothing to say, nothing shown. */ quiet?: boolean }) {
  const piece = stage.model.items.find((i) => i.key === stage.picked)
  const step = stage.run && stage.run.step >= 0 ? stage.model.motion?.steps[stage.run.step] : undefined
  const line = piece ? { title: piece.nameAr, text: piece.roleAr } : step ? { title: step.titleAr, text: step.textAr } : null
  if (!line && quiet) return null
  return (
    <div aria-live="polite">
      <p className="font-bold leading-6">{line?.title ?? 'اضغط على رقم، أو شغّل الحركة'}</p>
      {line && <p className="mt-1 text-sm leading-6 text-muted-foreground">{line.text}</p>}
    </div>
  )
}
